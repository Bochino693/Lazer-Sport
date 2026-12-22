/* ======================================================================
   A MOLDURA DAS PRANCHAS e as partes que toda folha usa: a letra forte, a
   cadeia de cotas, a régua, a seta, a tabela, as notas e as chamadas em
   volta do desenho. Usam: pranchas.js (o que é de todo projeto) e
   pranchas-mundo.js (o mundo de bolinhas). Só cálculo.
   ====================================================================== */
import { Folha as FolhaLisa, larguraDo as larguraLisa, quebrar as quebrarLisa } from "./papel.js";

/* LETRA FORTE: o padrão da casa em tudo o que sai para o cliente e para a fábrica. A conta das folhas é feita nos tamanhos de sempre e
   aqui cada letra cresce (as pequenas crescem mais) e os títulos vão em negrito; a medida do texto cresce junto, então a quebra de linha acompanha. */
export const MENOR_LETRA = 3; // mm no A3: 6 pontos quando a folha sai impressa em A4
export const maior = (t) => Math.max(MENOR_LETRA, t < 3.3 ? t * 1.32 : t < 5.3 ? t * 1.2 : t); const fonteForte = { h: "h", b: "b", t: "b" };
export const larguraDo = (t, tam, fonte = "h") => larguraLisa(t, maior(tam), fonteForte[fonte]); export const quebrar = (t, larg, tam, fonte = "h") => quebrarLisa(t, larg, maior(tam), fonteForte[fonte]);
export class Folha extends FolhaLisa {
  texto(x, y, s, o = {}) { return super.texto(x, y, s, { ...o, tam: maior(o.tam || 3), fonte: fonteForte[o.fonte || "h"] }); }
  paragrafo(x, y, larg, s, o = {}) { const tam = o.tam || 3, e = o.entre ? o.entre * 1.12 : maior(tam) * 1.3; for (const l of quebrar(s, larg, tam, o.fonte || "h")) { this.texto(x, y, l, o); y += e; } return y; }
}
export const C = { tinta: "#101a26", azul: "#1d4f86", marrom: "#8a3f1c", cinza: "#434e5a", fio: "#b9c2cb", claro: "#eef1f4", verde: "#3f7d58", vermelho: "#b3261e" };
export const ESCALAS = [10, 15, 20, 25, 30, 40, 50, 75, 100, 125, 150, 200, 250, 300];
export const TONS = ["#dbe8f3", "#dfeadd", "#f6e3e6", "#f7edcf", "#e6e0f2", "#d9edee"];
export const cm = (v) => { const n = Math.round(v * 1000) / 10; return (Number.isInteger(n) ? String(n) : n.toFixed(1)).replace(".", ","); };
export const br = (v, n = 2) => Number(v).toFixed(n).replace(".", ",");
export const escalaPara = (metrosL, metrosA, w, h) => ESCALAS.find((e) => (metrosL * 1000) / e <= w && (metrosA * 1000) / e <= h) || 500;
export const nivel = (v) => (v < 0.005 ? "±0,00" : "+" + br(v));

/* ---------------------------------------------------------------- a moldura e as partes comuns */
export function folha(ctx, titulo, sub, extra = {}) {
  const f = new Folha({ titulo }), p = ctx.projeto;
  f.meta = { grupo: extra.grupo || "Geral", titulo };
  f.texto(14, 14, (p.cliente || p.nome || "").toUpperCase() + (p.local ? "   /   " + p.local.toUpperCase() : ""), { tam: 3.6, fonte: "b", cor: C.azul });
  f.texto(406, 14, `${(p.nome || "").toUpperCase()}   /   ${p.revisao || "ESTUDO"}`, { tam: 3.6, fonte: "b", cor: C.azul, alinha: "d" });
  f.linha(14, 17.5, 406, 17.5, { cor: C.fio, esp: 0.2 });
  f.ret(14, 20.6, 2.2, 15.4, { fundo: "#e01b22" }); let tt = 9.6; while (tt > 6 && larguraDo(titulo, tt, "t") > 300) tt -= 0.3; f.texto(19, 28.4, titulo, { tam: tt, fonte: "t", cor: C.tinta });
  f.texto(19, 35.2, sub || "", { tam: 3.2, cor: C.cinza });
  (extra.direita || []).forEach((t, i) => f.texto(406, 24 + i * 5, t, { tam: i ? 3 : 3.8, fonte: i ? "h" : "b", alinha: "d", cor: i ? C.cinza : C.tinta }));
  f.linha(14, 283.5, 406, 283.5, { cor: C.fio, esp: 0.2 });
  f.texto(14, 288.5, extra.rodape || "PROJETO DE EXECUÇÃO · COTAS EM CENTÍMETROS · CONFERIR AS MEDIDAS NO LOCAL ANTES DE FABRICAR", { tam: 2.3, cor: C.cinza });
  f.texto(14, 292, `Lazer & Sport · ${p.data || ""}${p.aprovado ? " · aprovado" + (typeof p.aprovado === "string" ? " em " + p.aprovado : "") : " · estudo, ainda sem aprovação"}`, { tam: 2.3, cor: C.cinza });
  if (ctx.logo) { const lw = Math.min(20, (10.4 * ctx.logo.w) / ctx.logo.h); f.imagem(391 - lw, 284.6, lw, (lw * ctx.logo.h) / ctx.logo.w, ctx.logo.bytes, ctx.logo.w, ctx.logo.h, { alfa: ctx.logo.alfa, png: ctx.logo.png }); }
  return f;
}
/** A cadeia de cotas. `v`: os cortes (m) em ordem; `em(m)`: o ponto no papel. `lado`: "x" ou "z". */
export function cadeia(f, lado, v, em, onde, o = {}) {
  const cor = o.cor || C.tinta, tam = o.tam || 2.7;
  const L = (a, b, c, d) => (lado === "x" ? f.linha(a, b, c, d, { cor, esp: 0.12 }) : f.linha(b, a, d, c, { cor, esp: 0.12 }));
  const p = v.map(em);
  L(p[0] - 1.5, onde, p[p.length - 1] + 1.5, onde);
  p.forEach((x) => { L(x, onde - 1.6, x, onde + 1.6); f.linha(...(lado === "x" ? [x - 0.8, onde + 0.8, x + 0.8, onde - 0.8] : [onde - 0.8, x + 0.8, onde + 0.8, x - 0.8]), { cor, esp: 0.3 }); });
  let alto = 0;
  for (let i = 0; i < p.length - 1; i++) {
    const t = (o.textos && o.textos[i]) || cm(v[i + 1] - v[i]), m = (p[i] + p[i + 1]) / 2, vao = Math.abs(p[i + 1] - p[i]), cabe = larguraDo(t, tam) < vao - 0.6;
    if (!cabe && o.perfil && v[i + 1] - v[i] < o.perfil + 0.005) continue; // a largura do tubo vai escrita no título da folha
    alto = cabe ? 0 : (alto + 1) % 2 || (o.escada ? 2 : 1); const sobe = cabe ? 1.1 : alto === 2 ? 5.4 : 2.6, s = cabe ? tam : Math.min(tam, 2.3); if (!cabe && vao < 1.2 && !o.tudo) continue;
    if (lado === "x") f.texto(m, onde - sobe, t, { tam: s, alinha: "m", cor, fonte: "b" });
    else f.texto(onde - sobe, m, t, { tam: s, alinha: "m", cor, gira: -90, fonte: "b" });
  }
}
export function regua(f, x, y, esc) {
  const m = 1000 / esc, n = m > 45 ? 1 : m > 18 ? 2 : 5;
  for (let i = 0; i < n * 2; i++) f.ret(x + (i * m) / 2, y, m / 2, 1.3, { fundo: i % 2 ? "#ffffff" : C.tinta, cor: C.tinta, esp: 0.12 });
  for (let i = 0; i <= n; i++) f.texto(x + i * m, y + 4.4, String(i) + (i === n ? " m" : ""), { tam: 2.3, alinha: "m", cor: C.cinza });
}
export const bolha = (f, x, y, t, o = {}) => { f.circ(x, y, o.r || 2.9, { fundo: o.fundo || "#ffffff", cor: o.cor || C.tinta, esp: 0.2 }); f.texto(x, y + (o.tam || 2.9) * 0.35, t, { tam: o.tam || 2.9, fonte: "b", alinha: "m", cor: o.letra || C.tinta }); };
export function seta(f, x1, y1, x2, y2, o = {}) {
  const a = Math.atan2(y2 - y1, x2 - x1), t = o.ponta || 2.2, cor = o.cor || C.azul;
  f.linha(x1, y1, x2, y2, { cor, esp: o.esp || 0.35, traco: o.traco });
  f.poli([[x2 - t * Math.cos(a - 0.38), y2 - t * Math.sin(a - 0.38)], [x2, y2], [x2 - t * Math.cos(a + 0.38), y2 - t * Math.sin(a + 0.38)]], { cor, esp: o.esp || 0.35 });
}
/** Uma tabela simples. `cols`: [{ t, w, a }]; `linhas`: [[...]]. Devolve o y do fim. */
/** Quantas linhas da tabela cabem em `alto` mm (a linha com texto comprido ocupa duas). */
export function cabem(cols, linhas, alto, o = {}) { const alt = o.alt || 5, tam = o.tam || 2.6, dupla = Math.max(alt, maior(tam) * 2.24 + 1.1); let y = alt + 0.6, n = 0; for (const l of linhas) { const d = cols.some((c, i) => !(l[i] && l[i].cor) && larguraDo(String(l[i] ?? ""), tam, l.forte || c.b ? "b" : "h") > c.w - 2.2); y += d ? dupla : alt; if (y > alto) break; n++; } return n; }
export function tabela(f, x, y, cols, linhas, o = {}) {
  const alt = o.alt || 5, tam = o.tam || 2.6, L = cols.reduce((s, c) => s + c.w, 0);
  f.ret(x, y, L, alt + 0.6, { fundo: C.claro });
  let k = x;
  const px = (c, k0) => (c.a === "d" ? k0 + c.w - 1.5 : c.a === "m" ? k0 + c.w / 2 : k0 + 1.5);
  for (const c of cols) { f.texto(px(c, k), y + alt - 1.2, c.t, { tam: 2.3, fonte: "b", alinha: c.a || "e", cor: C.azul }); k += c.w; }
  y += alt + 0.6;
  const linhaDe = maior(tam) * 1.12;
  for (const l of linhas) {
    const quebra = cols.map((c, i) => { const v = l[i]; if (v && v.cor) return null; const t = String(v ?? ""), fonte = l.forte || c.b ? "b" : "h"; if (larguraDo(t, tam, fonte) <= c.w - 2.2) return [t]; const q = quebrar(t, c.w - 2.2, tam, fonte); if (q.length > 2) { let u = q.slice(1).join(" "); while (u.length > 3 && larguraDo(u + "…", tam, fonte) > c.w - 2.2) u = u.slice(0, -1); return [q[0], u.trim() + "…"]; } return q; }), dobra = o.dobra !== false && quebra.some((q) => q && q.length > 1), h = dobra ? Math.max(alt, linhaDe * 2 + 1.1) : alt;
    k = x;
    cols.forEach((c, i) => {
      const v = l[i], q = quebra[i];
      if (!q) f.ret(k + 1.5, y + (h - alt) / 2 + 0.9, c.w - 3, alt - 1.8, { fundo: v.cor, cor: C.fio, esp: 0.1, raio: 0.6 });
      else q.slice(0, dobra ? 2 : 1).forEach((t, n) => f.texto(px(c, k), dobra && q.length > 1 ? y + linhaDe * (n + 0.86) : y + h / 2 + maior(tam) * 0.34, t, { tam, alinha: c.a || "e", fonte: l.forte || c.b ? "b" : "h", cor: l.cor || C.tinta }));
      k += c.w;
    });
    y += h;
    f.linha(x, y, x + L, y, { cor: "#dde2e7", esp: 0.1 });
  }
  return y;
}
/** Uma coluna de notas: título e linhas (as em negrito começam com "*"). */
export function notas(f, x, y, larg, titulo, linhas, o = {}) {
  f.texto(x, y, titulo, { tam: 5, fonte: "t" });
  y += 6.5;
  for (const l of linhas) { const forte = l.startsWith("*"); y = f.paragrafo(x, y, larg, forte ? l.slice(1) : l, { tam: o.tam || 2.9, fonte: forte ? "b" : "h", cor: forte ? C.tinta : "#1d2732" }) + 0.9; }
  return y;
}
export const marcador = (f, x, y, larg, itens, o = {}) => { for (const t of itens) { f.ret(x, y - 2.1, 2.1, 2.1, { cor: C.cinza, esp: 0.15 }); y = f.paragrafo(x + 3.8, y, larg - 4, t, { tam: o.tam || 2.6, cor: "#1d2732" }) + 0.7; } return y; };

/** As chamadas em volta de um desenho: metade em cada lado, com a seta até o alvo. */
export function chamadas(f, area, itens) {
  const { x, y, w, h, larg } = area, meio = x + w / 2, ord = [...itens].sort((a, b) => a.px - b.px), metade = Math.ceil(ord.length / 2);
  for (const [lado, grupo] of [["e", ord.slice(0, metade)], ["d", ord.slice(metade)]]) {
    grupo.sort((a, b) => a.py - b.py);
    const altos = grupo.map((g) => 5.4 + g.linhas.reduce((s, l) => s + quebrar(l, larg, 2.9).length, 0) * 4.5), soma = altos.reduce((s, v) => s + v, 0), folga = Math.max(3, (h - soma) / (grupo.length + 1));
    let cy = y + Math.min(folga, 14);
    grupo.forEach((g, i) => {
      const cor = i % 2 ? C.marrom : C.azul, tx = lado === "e" ? x : x + w - larg;
      // desce até perto do alvo, sem passar por cima da próxima
      const resto = altos.slice(i).reduce((s, v) => s + v + 3, 0), alvo = Math.min(g.py - altos[i] / 2, y + h - resto);
      cy = Math.max(cy, alvo);
      let tt = 4.3; while (tt > 2.9 && larguraDo(g.titulo, tt, "b") > larg) tt -= 0.1; f.texto(tx, cy + 4, g.titulo, { tam: tt, cor, fonte: "b" });
      let ly = cy + 9;
      for (const l of g.linhas) ly = f.paragrafo(tx, ly, larg, l, { tam: 2.9, entre: 4, cor: "#1d2732" });
      const lw = Math.min(larg, larguraDo(g.titulo, tt, "b")), sx = lado === "e" ? tx + lw + 2 : tx - 2, sy = cy + 2.6, cot = lado === "e" ? Math.max(sx + 3, x + larg + 3) : Math.min(sx - 3, x + w - larg - 3);
      f.linha(sx, sy, cot, sy, { cor, esp: 0.35 });
      seta(f, cot, sy, g.px, g.py, { cor });
      cy += altos[i] + 3;
    });
  }
  void meio;
}
