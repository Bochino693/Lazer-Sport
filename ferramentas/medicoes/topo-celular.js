/* MEDIÇÃO DO TOPO NO CELULAR (LEIA-ME-V10, seções 160 e 161).

   Abre a loja logado (o selo de pontos aparece) e confere, em 360, 375, 390,
   414 e 430 px, que NENHUM botão do cabeçalho passa da borda da tela e que
   nada se sobrepõe: marca, pontos, conta, carrinho e WhatsApp.

   Uso (Playwright do Node, com um servidor local rodando):
     SITE=http://127.0.0.1:8011 SESSAO=<sessionid de uma conta> node ferramentas/medicoes/topo-celular.js
   Sai com código 1 se algo passar da tela. */
const { chromium } = require("playwright");
const SITE = process.env.SITE || "http://127.0.0.1:8000";
const SESSAO = process.env.SESSAO || "";
const LARGURAS = [360, 375, 390, 414, 430];
(async () => {
  const navegador = await chromium.launch();
  let falhou = false;
  for (const largura of LARGURAS) {
    const ctx = await navegador.newContext({
      viewport: { width: largura, height: 800 }, isMobile: true, hasTouch: true,
      userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36",
    });
    if (SESSAO) await ctx.addCookies([{ name: "sessionid", value: SESSAO, url: SITE }]);
    const p = await ctx.newPage();
    await p.goto(SITE + "/loja/", { waitUntil: "load" });
    await p.waitForTimeout(800);
    const r = await p.evaluate(() => {
      const nomes = { marca: ".ls-faixa-marca", pontos: ".ls-topo-pontos", conta: ".ls-topo .user-icon", carrinho: ".ls-topo-carrinho", whats: ".ls-topo-cta" };
      const caixas = {};
      for (const [nome, sel] of Object.entries(nomes)) {
        const n = document.querySelector(sel);
        if (!n || n.offsetParent === null) continue;
        const b = n.getBoundingClientRect();
        caixas[nome] = [Math.round(b.left), Math.round(b.right)];
      }
      return { caixas, largura: innerWidth, rolagem: document.documentElement.scrollWidth > innerWidth + 1 };
    });
    const ordem = Object.values(r.caixas).sort((a, b) => a[0] - b[0]);
    const fora = Object.entries(r.caixas).filter(([, c]) => c[1] > r.largura || c[0] < 0).map(([n]) => n);
    const sobrepostos = ordem.some((c, i) => i > 0 && c[0] < ordem[i - 1][1]);
    const ok = !fora.length && !sobrepostos && !r.rolagem && (!SESSAO || r.caixas.pontos);
    if (!ok) falhou = true;
    console.log(`${largura} px ${ok ? "OK" : "FALHOU"}`, JSON.stringify(r.caixas), fora.length ? "fora: " + fora.join(", ") : "", sobrepostos ? "sobreposto" : "");
    await ctx.close();
  }
  await navegador.close();
  process.exit(falhou ? 1 : 0);
})();
