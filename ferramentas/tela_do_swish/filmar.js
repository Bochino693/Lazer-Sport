/* ======================================================================
   O TELÃO DO SWISH ARENA, a cesta do parque de trampolins do Montar
   espaço kids 3D.

   Filma uma partida de verdade do jogo da casa (o mesmo motor do site,
   core/static/site/arena/jogos/basquete.js, na variante "swish"): um robô
   arremessa, a física do jogo leva a bola, o placar anda. O relógio e o
   sorteio são deste programa: rodar outra vez dá exatamente as mesmas
   imagens.

   Sai em sistema_interno/static/interno/arquiteto/maquinas/swish-arena/:
     tela.webp       a partida: 40 quadros (5 x 8) a 10 por segundo; os 38
                     primeiros são jogo, os 2 últimos a marca do jogo, que
                     fica quase um segundo na tela, como na máquina de verdade
                     entre uma ficha e outra (a emenda do laço some aí).
                     O computador usa esta.
     tela-leve.webp  a mesma, menor: celular e aparelho fraco.
     parada.webp     4 momentos bonitos (2 x 2), nítidos: a foto, a folha, o
                     .glb, o Blender e quem pediu menos movimento.
     letreiro.webp   o letreiro aceso SWISH ARENA.
   A marca (marca.webp, aqui do lado) é a abertura do jogo da casa, o
   Basquete Horizontal, no 16:9 da tela.
   Quem mostra: telao-swish.js (os números da tira estão lá, em SWISH) e o
   movimento "tela" de vida.js. Mudou uma imagem? Suba VERSAO em
   telao-swish.js. Mudou a câmera do jogo? Acerte CESTA_NA_TELA em parque.js,
   que é onde o aro de ferro fica (o teste acusa).

   Como rodar (não precisa do site no ar):

       node ferramentas/tela_do_swish/filmar.js [pasta de saída] [--provas pasta]

   Precisa do Playwright com o Chromium. Nada muda no site: tudo acontece
   na página aberta por este programa.
   ====================================================================== */
const fs = require("fs");
const http = require("http");
const path = require("path");
const { chromium } = require("playwright");

const RAIZ = path.resolve(__dirname, "../..");
const ESTATICOS = path.join(RAIZ, "core/static");
const SAIDA = path.join(RAIZ, "sistema_interno/static/interno/arquiteto/maquinas/swish-arena");
const TIPOS = { ".js": "application/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".html": "text/html" };

/* O roteiro: a partida começa no meio da FASE 2, para o placar já estar alto, e termina com a meta batida. */
const ROTEIRO = {
  semente: 20, fps: 10, jogo: 38, colunas: 5, linhas: 8,
  comeco: { fase: 1, tempo: 24.5, pontos: 26, daFase: 6, cestas: 12, maiorCombo: 3, recorde: 40 },
  descanso: 0.62, // segundos entre um arremesso e outro do robô
  corre: 1.3, // segundos de jogo antes do primeiro quadro: já há bola no ar
  paradas: [5, 16, 28, 35], // os quadros que ficam bons parados
  quadro: [408, 230], leve: [240, 135], parada: [512, 288], // o tamanho de cada imagem
  qualidade: { tela: 0.46, leve: 0.5, parada: 0.76, letreiro: 0.88 },
  marca: { x: 92, y: 196, w: 872, h: 356, rede: 664, pe: 500 }, // o recorte de SWISH + ARENA dentro de marca.webp; à direita da rede e acima do pé só vale o branco
};

const PAGINA = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/vendor/fontes.css"><body style="margin:0;background:#000"></body>`;

function servidor() {
  return new Promise((ok) => {
    const s = http.createServer((pedido, resposta) => {
      const caminho = decodeURIComponent(new URL(pedido.url, "http://x").pathname);
      if (caminho === "/marca.webp") { resposta.writeHead(200, { "content-type": "image/webp" }); fs.createReadStream(path.join(__dirname, "marca.webp")).pipe(resposta); return; }
      if (caminho === "/") { resposta.writeHead(200, { "content-type": "text/html" }); resposta.end(PAGINA); return; }
      const arquivo = path.join(ESTATICOS, path.normalize(caminho));
      if (!arquivo.startsWith(ESTATICOS + path.sep) || !fs.existsSync(arquivo)) { resposta.writeHead(404); resposta.end(); return; }
      resposta.writeHead(200, { "content-type": TIPOS[path.extname(arquivo)] || "application/octet-stream" });
      fs.createReadStream(arquivo).pipe(resposta);
    }).listen(0, "127.0.0.1", () => ok(s));
  });
}

/* ---------------------------------------------------------------- roda dentro da página */
async function filmarNaPagina(R) {
  // o relógio e o sorteio são do programa: a mesma semente, o mesmo filme
  let agora = 1000, semente = R.semente;
  performance.now = () => agora;
  Math.random = () => { semente = (semente * 16807) % 2147483647; return (semente - 1) / 2147483646; };
  for (let i = 0; i < 50; i++) Math.random();
  await Promise.all(["500", "700", "800", "900"].map((p) => document.fonts.load(`${p} 40px Poppins`)));
  const pasta = "/site/arena/jogos/", modulo = (await import(pasta + "basquete.js")).default;
  const abre = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const img = {}; for (const [nome, arquivo] of Object.entries(modulo.artes)) img[nome] = await abre(pasta + arquivo);
  const marca = await abre("/marca.webp");

  const tela = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  /** Encolhe em metades antes do tamanho final: a letra pequena do placar sai lisa. */
  const encolher = (de, w, h) => { let c = de; while (c.width / 2 >= w * 1.01) { const n = tela(Math.round(c.width / 2), Math.round(c.height / 2)), g = n.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, n.width, n.height); c = n; } const n = tela(w, h), g = n.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, w, h); return n; };

  const E = 2, W = 960, H = 540;
  const api = {
    variante: "swish", W, H, img, reduzido: false, som() {}, placar() {}, vibrar() {}, terminar() {},
    texto(ctx, texto, x, y, { tamanho = 32, cor = "#fff", alinhar = "center", peso = 800, contorno = null, base = "middle" } = {}) {
      ctx.save(); ctx.font = `${peso} ${Math.round(tamanho)}px Poppins, Manrope, system-ui, sans-serif`; ctx.textAlign = alinhar; ctx.textBaseline = base;
      if (contorno) { ctx.lineJoin = "round"; ctx.lineWidth = Math.max(2, tamanho * 0.14); ctx.strokeStyle = contorno; ctx.strokeText(texto, x, y); }
      ctx.fillStyle = cor; ctx.fillText(texto, x, y); ctx.restore();
    },
  };
  localStorage.setItem("ls-jogo-recorde:swish-arena", String(R.comeco.recorde));
  const p = modulo.criar(api), c = tela(W * E, H * E), ctx = c.getContext("2d"); ctx.imageSmoothingQuality = "high";
  p.iniciar();
  // a partida já andando: a fase, o tempo e os pontos do roteiro
  const C = R.comeco; p.prepararFase(C.fase); p.comecarTempo(); p.contagem = null; p.clarao = 0; p.agendaLogica.length = 0; p.agendaFx.length = 0;
  p.passou[0] = true; p.pontos = C.pontos; p.pontosFase[0] = C.pontos - C.daFase; p.pontosFase[C.fase] = C.daFase; p.cestas = C.cestas; p.maiorCombo = C.maiorCombo; p.recordeAntigo = C.recorde;
  p.decorrido = p.total - C.tempo; p.ultimaCesta = p.decorrido - 9;

  const passo = 1 / 60, desenha = () => { ctx.setTransform(E, 0, 0, E, 0, 0); ctx.clearRect(0, 0, W, H); p.desenhar(ctx); };
  let solta = 0; // quanto falta para o próximo arremesso do robô
  const anda = () => { agora += passo * 1000; solta -= passo; p.atualizar(passo); const m = p.mao; if (solta <= 0 && m && m.chega >= 1 && p.podeArremessar()) { p.arremessar(m, 1 + (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.04); solta = R.descanso; } desenha(); };
  for (let i = 0; i < R.corre * 60; i++) anda();
  const quadros = [], diario = []; for (let q = 0; q < R.jogo; q++) { const n = tela(c.width, c.height); n.getContext("2d").drawImage(c, 0, 0); quadros.push(n); diario.push(`${q}: ${p.pontos} pts, ${p.tempo.toFixed(1)} s, combo ${p.combo}${p.fogo > 0 ? ", em chamas" : ""}, no ar ${p.bolas.filter((b) => b.estado === "voo").length}`); for (let i = 0; i < 60 / R.fps; i++) anda(); }

  // a marca: a capa do jogo, no 16:9 da tela; antes dela, a virada (a última imagem da partida derrete na capa)
  const capa = tela(W * E, H * E), g = capa.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(marca, 0, 0, W * E, H * E);
  const virada = tela(W * E, H * E), v = virada.getContext("2d"); v.drawImage(quadros[R.jogo - 1], 0, 0); v.globalAlpha = 0.62; v.drawImage(capa, 0, 0); v.globalAlpha = 1; v.globalCompositeOperation = "lighter"; v.fillStyle = "rgba(255,150,60,.16)"; v.fillRect(0, 0, W * E, H * E); quadros.push(virada, capa);

  const tira = (lista, colunas, linhas, w, h) => { const t = tela(colunas * w, linhas * h), q = t.getContext("2d"); lista.forEach((im, i) => q.drawImage(encolher(im, w, h), (i % colunas) * w, Math.floor(i / colunas) * h)); return t; };
  const url = (t, k) => t.toDataURL("image/webp", k), saida = {};
  saida["tela.webp"] = url(tira(quadros, R.colunas, R.linhas, ...R.quadro), R.qualidade.tela);
  saida["tela-leve.webp"] = url(tira(quadros, R.colunas, R.linhas, ...R.leve), R.qualidade.leve);
  saida["parada.webp"] = url(tira(R.paradas.map((i) => quadros[i]), 2, 2, ...R.parada), R.qualidade.parada);

  saida["letreiro.webp"] = url(letreiro(), R.qualidade.letreiro);
  const provas = R.provas ? quadros.map((q) => encolher(q, 480, 270).toDataURL("image/jpeg", 0.85)) : [];
  return { saida, diario, provas };

  /** O letreiro 4:1: a marca no meio, entre as faixas laranja e roxas da casa. */
  function letreiro() {
    const LW = 1024, LH = 256, L = tela(LW, LH), l = L.getContext("2d"), f = l.createLinearGradient(0, 0, 0, LH); l.imageSmoothingQuality = "high"; f.addColorStop(0, "#2a1160"); f.addColorStop(0.5, "#12082e"); f.addColorStop(1, "#2a1160"); l.fillStyle = f; l.fillRect(0, 0, LW, LH);
    for (const lado of [0, 1]) { l.save(); if (lado) { l.translate(LW, 0); l.scale(-1, 1); } for (const [x, w, cor] of [[-70, 84, "#ff7a1a"], [34, 30, "#7a2cff"], [80, 13, "#ff7a1a"], [106, 6, "#b880ff"]]) { l.fillStyle = cor; l.beginPath(); l.moveTo(x + 84, 0); l.lineTo(x + 84 + w, 0); l.lineTo(x + w, LH); l.lineTo(x, LH); l.fill(); } l.restore(); }
    // a marca sai do fundo escuro pelo claro dela; as faíscas da bola, à direita, ficam de fora
    const { x, y, w, h, rede, pe } = R.marca, t = tela(w, h), g2 = t.getContext("2d"); g2.drawImage(marca, x, y, w, h, 0, 0, w, h); const d = g2.getImageData(0, 0, w, h), a = d.data;
    for (let i = 0; i < a.length; i += 4) { const px = x + ((i / 4) % w), py = y + Math.floor(i / 4 / w), forte = Math.max(a[i], a[i + 1], a[i + 2]), branco = Math.min(a[i], a[i + 1], a[i + 2]); a[i + 3] = Math.max(0, Math.min(255, (px > rede && py < pe ? branco - 90 : forte - 70) * 2.4)); } g2.putImageData(d, 0, 0);
    const alto = 236, largo = (w * alto) / h; l.shadowColor = "#a45bff"; l.shadowBlur = 22; l.drawImage(t, (LW - largo) / 2, (LH - alto) / 2, largo, alto); return L;
  }
}

(async () => {
  const args = process.argv.slice(2), k = args.indexOf("--provas"), provas = k >= 0 ? args.splice(k, 2)[1] : null, saida = args[0] || SAIDA;
  const s = await servidor(), navegador = await chromium.launch({ args: ["--disable-accelerated-2d-canvas"] });
  try {
    const p = await navegador.newPage(); p.on("pageerror", (e) => console.log("erro na página:", e.message));
    await p.goto(`http://127.0.0.1:${s.address().port}/`);
    const r = await p.evaluate(filmarNaPagina, { ...ROTEIRO, provas: !!provas });
    fs.mkdirSync(saida, { recursive: true });
    for (const [nome, url] of Object.entries(r.saida)) { const b = Buffer.from(url.split(",")[1], "base64"); fs.writeFileSync(path.join(saida, nome), b); console.log(`${nome}: ${Math.round(b.length / 1024)} KB`); }
    if (provas) { fs.mkdirSync(provas, { recursive: true }); r.provas.forEach((u, i) => fs.writeFileSync(path.join(provas, `quadro-${String(i).padStart(2, "0")}.jpg`), Buffer.from(u.split(",")[1], "base64"))); }
    console.log(r.diario.join("\n"));
  } finally { await navegador.close(); s.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
