/* ======================================================================
   O VISOR DOS OBJETOS 3D e as fotos dos cartões, na tela Objetos 3D.

     LSObjetos3D.ver({ nome, url, medidas, urlSite, jogo, jogoUrl, editar, usar })
         abre a janela com o objeto girando, as medidas à vista e as cores do arquivo
     LSObjetos3D.carregar(url, { tela, aviso, cores })   o mesmo desenho em outra tela
     LSObjetos3D.previas(raiz)   tira a foto dos cartões que aparecem

   É o mesmo desenho da página do brinquedo.
   ====================================================================== */
LSTela.pronto(function () {
  "use strict";
  var telaDoVisor = document.getElementById("visor3d");
  if (!telaDoVisor) return;
  /* ---- o visor: o mesmo desenho da página do brinquedo, dentro da janela ---- */
  var visor = document.getElementById("visor3d");
  var tela = document.getElementById("visor3dTela");
  var aviso = document.getElementById("visor3dAviso");
  var coresCaixa = document.getElementById("visor3dCores");
  var motor = null;   // { parar() } do objeto aberto agora
  var modulos = null; // three, leitor e cores, baixados uma vez
  var comMedidas = true; // as medidas nascem à vista; o botão do visor esconde
  var VISTA_INICIAL = { giro: 0.55, inclinacao: 0.22, perto: 1 };

  function limitar(v, a, b) { return Math.min(b, Math.max(a, v)); }

  /* O que o visor e as prévias dos cartões têm em comum: os módulos, a luz
     da cena, o objeto de pé no centro e a câmera olhando para ele. */
  async function carregarModulos() {
    if (!modulos) {
      var m = await Promise.all([import(visor.dataset.three), import(visor.dataset.gltf), import(visor.dataset.cores3d)]);
      modulos = { T: m[0], leitor: m[1], cores3d: m[2] };
    }
    return modulos;
  }
  function montarCena(T) {
    var cena = new T.Scene();
    cena.add(new T.HemisphereLight("#ffffff", "#9aa8bd", 1.6));
    var sol = new T.DirectionalLight("#ffffff", 2.2); sol.position.set(4, 9, 7); cena.add(sol);
    var contra = new T.DirectionalLight("#cfe0ff", 0.9); contra.position.set(-6, 4, -8); cena.add(contra);
    return cena;
  }
  function centrar(T, objeto) {
    var caixa = new T.Box3().setFromObject(objeto);
    var tamanho = caixa.getSize(new T.Vector3());
    objeto.position.x -= (caixa.min.x + caixa.max.x) / 2;
    objeto.position.z -= (caixa.min.z + caixa.max.z) / 2;
    objeto.position.y -= caixa.min.y;
    return { raio: Math.max(tamanho.length() / 2, 0.01), alvo: new T.Vector3(0, tamanho.y / 2, 0), tamanho: tamanho };
  }
  function distanciaDaCamera(camera, raio) { return raio / Math.sin(((camera.fov / 2) * Math.PI) / 180); } // a esfera inteira no quadro: a máquina alta não perde o letreiro nem o pé
  function apontarCamera(camera, alvo, vista, d) {
    camera.position.set(alvo.x + Math.sin(vista.giro) * Math.cos(vista.inclinacao) * d, alvo.y + Math.sin(vista.inclinacao) * d, alvo.z + Math.cos(vista.giro) * Math.cos(vista.inclinacao) * d);
    camera.lookAt(alvo);
  }

  /* As três medidas em volta do objeto: a linha é do 3D, o número é texto da página (sempre de frente e sempre legível). */
  function porMedidas(T, cena, tela, tamanho, raio) {
    var x = tamanho.x / 2, y = tamanho.y, z = tamanho.z / 2, f = raio * 0.09, t = raio * 0.03, pontos = [], rotulos = [], grupo = new T.Group();
    var cor = getComputedStyle(tela).getPropertyValue("--acento-claro").trim() || "orange";
    [[[-x, 0, z + f], [x, 0, z + f], tamanho.x, "Largura", [0, 0, t]], [[x + f, 0, z], [x + f, 0, -z], tamanho.z, "Profundidade", [t, 0, 0]], [[-x - f, 0, z], [-x - f, y, z], y, "Altura", [t, 0, 0]]].forEach(function (c) {
      var a = c[0], b = c[1], d = c[4];
      [a, b].forEach(function (p) { pontos.push(p[0] - d[0], p[1], p[2] - d[2], p[0] + d[0], p[1], p[2] + d[2]); });
      pontos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      var r = document.createElement("span"); r.className = "ls-visor3d-cota"; r.title = c[3]; r.textContent = c[2].toFixed(2).replace(".", ",") + " m"; tela.parentNode.appendChild(r);
      rotulos.push({ el: r, meio: new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2) });
    });
    var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pontos, 3));
    grupo.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: new T.Color(cor), depthTest: false, transparent: true }))); grupo.renderOrder = 9; cena.add(grupo);
    var v = new T.Vector3();
    return {
      mostrar: function (sim) { grupo.visible = sim; rotulos.forEach(function (r) { r.el.hidden = !sim; }); },
      seguir: function (camera) {
        var L = tela.clientWidth, A = tela.clientHeight;
        rotulos.forEach(function (r) { v.copy(r.meio).project(camera); r.el.style.transform = "translate(-50%, -50%) translate(" + Math.round(Math.min(L - 34, Math.max(34, (v.x + 1) / 2 * L))) + "px," + Math.round(Math.min(A - 14, Math.max(14, (1 - v.y) / 2 * A))) + "px)"; });
      },
      tirar: function () { rotulos.forEach(function (r) { r.el.remove(); }); g.dispose(); }
    };
  }

  /* `onde`: outra tela para o mesmo desenho (a prévia da janela "Criar
     objeto 3D"): { tela, aviso, cores }. Sem ele, é o visor. */
  async function carregar(url, onde) {
    var tela = (onde && onde.tela) || document.getElementById("visor3dTela");
    var aviso = (onde && onde.aviso) || document.getElementById("visor3dAviso");
    var coresCaixa = (onde && onde.cores) || document.getElementById("visor3dCores");
    if (!onde && motor) { motor.parar(); motor = null; }
    coresCaixa.replaceChildren();
    aviso.hidden = false; aviso.textContent = "Carregando o 3D…";
    await carregarModulos();
    var T = modulos.T;
    var renderer = new T.WebGLRenderer({ canvas: tela, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    var cena = montarCena(T);
    var camera = new T.PerspectiveCamera(32, 1, 0.01, 100);
    var gltf = await new modulos.leitor.GLTFLoader().loadAsync(url);
    var objeto = gltf.scene;
    var quadro = centrar(T, objeto);
    cena.add(objeto);
    var cotas = onde ? null : porMedidas(T, cena, tela, quadro.tamanho, quadro.raio);
    var raio = quadro.raio * (cotas ? 1.08 : 1);
    var alvo = quadro.alvo;
    camera.near = raio / 100; camera.far = raio * 30;
    var vista = Object.assign({}, VISTA_INICIAL), meta = Object.assign({}, VISTA_INICIAL);
    var distanciaBase = distanciaDaCamera(camera, raio);
    var vivo = true, sozinho = true, parado = 0, sujo = true, anterior = 0, fotografado = false;
    function posicionar() {
      apontarCamera(camera, alvo, vista, distanciaBase * vista.perto * (camera.aspect < 1 ? 1.25 : 1));
    }
    function medir() {
      var r = tela.getBoundingClientRect();
      if (!r.width || !r.height) return;
      renderer.setSize(r.width, r.height, false);
      camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); sujo = true;
    }
    function passo(agora) {
      if (!vivo) return;
      requestAnimationFrame(passo);
      var dt = Math.min(0.05, (agora - (anterior || agora)) / 1000); anterior = agora;
      if (!sozinho && (parado += dt) > 5) sozinho = true;
      if (sozinho) meta.giro += dt * 0.25;
      var k = 1 - Math.exp(-dt * 12);
      var antes = vista.giro + vista.inclinacao + vista.perto;
      vista.giro += (meta.giro - vista.giro) * k; vista.inclinacao += (meta.inclinacao - vista.inclinacao) * k; vista.perto += (meta.perto - vista.perto) * k;
      if (Math.abs(vista.giro + vista.inclinacao + vista.perto - antes) > 1e-5) sujo = true;
      if (!sujo) return;
      sujo = false; posicionar(); if (cotas) cotas.mostrar(comMedidas && fotografado); renderer.render(cena, camera); if (cotas) cotas.seguir(camera);
      if (!fotografado && !onde) { fotografado = true; fotoDoVisor(url, tela); sujo = true; } // a foto do cartão sai limpa; as medidas entram no quadro seguinte
    }
    var dedos = new Map(), pinca = 0;
    function mexeu() { sozinho = false; parado = 0; }
    var ouvintes = {
      pointerdown: function (e) { tela.setPointerCapture(e.pointerId); dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (dedos.size === 2) { var p = Array.from(dedos.values()); pinca = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); } mexeu(); },
      pointermove: function (e) {
        var a = dedos.get(e.pointerId); if (!a) return;
        var b = { x: e.clientX, y: e.clientY }; dedos.set(e.pointerId, b);
        if (dedos.size === 1) { var largura = tela.clientWidth || 1; meta.giro -= ((b.x - a.x) / largura) * Math.PI * 1.6; meta.inclinacao = limitar(meta.inclinacao + ((b.y - a.y) / largura) * Math.PI, -0.05, 1.25); }
        else if (dedos.size === 2) { var p = Array.from(dedos.values()); var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); if (pinca) meta.perto = limitar(meta.perto * (pinca / d), 0.45, 2.2); pinca = d; }
        mexeu();
      },
      pointerup: function (e) { dedos.delete(e.pointerId); pinca = 0; },
      pointercancel: function (e) { dedos.delete(e.pointerId); pinca = 0; },
      wheel: function (e) { e.preventDefault(); meta.perto = limitar(meta.perto * Math.exp(e.deltaY * 0.0012), 0.45, 2.2); mexeu(); },
      dblclick: function () { meta.giro = Math.round(meta.giro / (Math.PI * 2)) * Math.PI * 2 + 0.55; meta.inclinacao = 0.22; meta.perto = 1; mexeu(); }
    };
    Object.keys(ouvintes).forEach(function (n) { tela.addEventListener(n, ouvintes[n], n === "wheel" ? { passive: false } : undefined); });
    var observador = new ResizeObserver(medir); observador.observe(tela);
    var cores = modulos.cores3d.coresDoObjeto(gltf);
    if (cores.length > 1) {
      var rotulo = document.createElement("span"); rotulo.textContent = "Cores:";
      var corAtual = 0, corAnterior = 0;
      var botoes = cores.map(function (cor, i) {
        var botao = document.createElement("button"); botao.type = "button"; botao.setAttribute("aria-pressed", i === 0 ? "true" : "false");
        var amostra = modulos.cores3d.amostraDaCor(gltf, cor); if (amostra) botao.style.setProperty("--amostra", amostra);
        var bolinha = document.createElement("i"); bolinha.setAttribute("aria-hidden", "true");
        botao.append(bolinha, document.createTextNode(cor.nome));
        botao.addEventListener("click", async function () {
          // tocar de novo na cor escolhida volta para a anterior (ou para a original)
          var k = i;
          if (k === corAtual) { if (k === 0) return; k = corAnterior === k ? 0 : corAnterior; }
          corAnterior = corAtual; corAtual = k;
          botoes.forEach(function (x, j) { x.setAttribute("aria-pressed", j === k ? "true" : "false"); });
          await modulos.cores3d.aplicarCor(gltf, cores[k]); sujo = true;
        });
        return botao;
      });
      coresCaixa.replaceChildren.apply(coresCaixa, [rotulo].concat(botoes));
    }
    aviso.hidden = true;
    medir(); requestAnimationFrame(passo);
    var este = { parar: function () {
      vivo = false; observador.disconnect();
      Object.keys(ouvintes).forEach(function (n) { tela.removeEventListener(n, ouvintes[n]); });
      if (cotas) cotas.tirar();
      renderer.dispose();
    }, repintar: function () { sujo = true; } };
    if (!onde) motor = este;
    return este;
  }

  /* ---- a prévia 3D dos cartões ----
     Uma foto do objeto, tirada UMA vez por aparelho e guardada no navegador
     (localStorage, pelo endereço do arquivo -- trocou o .glb, o endereço muda).
     Sai de dois jeitos, e nenhum deles baixa nada duas vezes:
       * ao abrir "Ver em 3D": o primeiro quadro do visor vira a foto, sem
         baixar mais nada (o objeto já está carregado);
       * sozinha, quando o cartão chega perto da tela: um desenhista só (um
         WebGLRenderer fora da página), um objeto por vez, e o .glb baixado
         com limite -- 4 MB, ou 1 MB com a economia de dados da hospedagem
         ligada (`data-ls-economia`). Passou do limite, o download para no
         meio e o cartão fica com o cubo. Com "economizar dados" no aparelho,
         nada é baixado sozinho.
     Tudo o que falha aqui só deixa o cubo no lugar: a tela não depende disso. */
  var PREFIXO_DA_PREVIA = "ls-previa3d:";
  var LARGURA_DA_PREVIA = 480, ALTURA_DA_PREVIA = 300;
  var economiaDaHospedagem = !!document.body && document.body.getAttribute("data-ls-economia") === "1";
  var LIMITE_DA_PREVIA = (economiaDaHospedagem ? 1 : 4) * 1024 * 1024;
  var conexao = navigator.connection || {};
  var pouparDados = !!conexao.saveData || /2g/.test(conexao.effectiveType || "");
  var previas = window.LSPrevias3D || (window.LSPrevias3D = { fotos: {}, pedidos: {}, fila: Promise.resolve(), pendentes: 0, desenhista: null });

  function caixasDoArquivo(url) {
    return Array.prototype.filter.call(document.querySelectorAll("[data-previa3d]"), function (caixa) { return caixa.dataset.previa3d === url; });
  }
  function fotoGuardada(url) {
    if (previas.fotos[url]) return previas.fotos[url];
    try { return localStorage.getItem(PREFIXO_DA_PREVIA + url) || ""; } catch (erro) { return ""; }
  }
  function mostrarPrevia(caixa, foto) {
    if (caixa.querySelector("img")) return;
    var img = new Image();
    img.alt = ""; img.decoding = "async";
    img.onload = function () { caixa.classList.remove("carregando", "sem-previa"); caixa.classList.add("pronta"); caixa.removeAttribute("title"); };
    img.onerror = function () { caixa.classList.remove("carregando"); img.remove(); };
    img.src = foto;
    caixa.appendChild(img);
  }
  function guardarFoto(url, foto) {
    if (!foto) return;
    previas.fotos[url] = foto;
    try { localStorage.setItem(PREFIXO_DA_PREVIA + url, foto); } catch (erro) {
      // cheio: as prévias antigas saem (as de arquivos trocados ficariam para sempre)
      try {
        Object.keys(localStorage).forEach(function (chave) { if (chave.indexOf(PREFIXO_DA_PREVIA) === 0) localStorage.removeItem(chave); });
        localStorage.setItem(PREFIXO_DA_PREVIA + url, foto);
      } catch (erro2) { /* bloqueado: fica só na memória desta aba */ }
    }
    caixasDoArquivo(url).forEach(function (caixa) { mostrarPrevia(caixa, foto); });
  }
  // o primeiro quadro do visor, reduzido para o cartão (chamado logo depois de desenhar)
  function fotoDoVisor(url, origem) {
    if (fotoGuardada(url) || !caixasDoArquivo(url).length || !origem.width || !origem.height) return;
    try {
      var quadro = document.createElement("canvas");
      quadro.width = LARGURA_DA_PREVIA; quadro.height = ALTURA_DA_PREVIA;
      var escala = Math.min(LARGURA_DA_PREVIA / origem.width, ALTURA_DA_PREVIA / origem.height);
      var w = origem.width * escala, h = origem.height * escala;
      quadro.getContext("2d").drawImage(origem, (LARGURA_DA_PREVIA - w) / 2, (ALTURA_DA_PREVIA - h) / 2, w, h);
      guardarFoto(url, quadro.toDataURL("image/webp", 0.82));
    } catch (erro) { /* sem foto: o cartão fica com o cubo */ }
  }
  function grande() { var erro = new Error("arquivo grande para a prévia"); erro.grande = true; return erro; }
  async function baixarComLimite(url, limite) {
    var controle = new AbortController();
    var resposta = await fetch(url, { signal: controle.signal });
    if (!resposta.ok) throw new Error("HTTP " + resposta.status);
    if (Number(resposta.headers.get("content-length") || 0) > limite) { controle.abort(); throw grande(); }
    if (!resposta.body || !resposta.body.getReader) {
      var inteiro = await resposta.arrayBuffer();
      if (inteiro.byteLength > limite) throw grande();
      return inteiro;
    }
    var leitor = resposta.body.getReader(), partes = [], lidos = 0;
    for (;;) {
      var pedaco = await leitor.read();
      if (pedaco.done) break;
      lidos += pedaco.value.byteLength;
      if (lidos > limite) { controle.abort(); throw grande(); }
      partes.push(pedaco.value);
    }
    var junto = new Uint8Array(lidos), posicao = 0;
    partes.forEach(function (parte) { junto.set(parte, posicao); posicao += parte.byteLength; });
    return junto.buffer;
  }
  function descartar(raiz) {
    raiz.traverse(function (no) {
      if (no.geometry) no.geometry.dispose();
      (Array.isArray(no.material) ? no.material : (no.material ? [no.material] : [])).forEach(function (material) {
        Object.keys(material).forEach(function (chave) { if (material[chave] && material[chave].isTexture) material[chave].dispose(); });
        material.dispose();
      });
    });
  }
  async function fotografar(url) {
    if (fotoGuardada(url)) return fotoGuardada(url); // o visor pode ter chegado antes
    await carregarModulos();
    var T = modulos.T;
    var dados = await baixarComLimite(url, LIMITE_DA_PREVIA);
    var base = url.split(/[?#]/)[0].replace(/[^/]*$/, "");
    var gltf = await new Promise(function (ok, falha) { new modulos.leitor.GLTFLoader().parse(dados, base, ok, falha); });
    if (!previas.desenhista) {
      var desenhista = new T.WebGLRenderer({ canvas: document.createElement("canvas"), antialias: true, alpha: true, preserveDrawingBuffer: true });
      desenhista.setPixelRatio(1);
      desenhista.setSize(LARGURA_DA_PREVIA, ALTURA_DA_PREVIA, false);
      desenhista.toneMapping = T.ACESFilmicToneMapping;
      desenhista.outputColorSpace = T.SRGBColorSpace;
      desenhista.setClearColor(0x000000, 0);
      previas.desenhista = desenhista;
    }
    var objeto = gltf.scene;
    try {
      var cena = montarCena(T);
      var quadro = centrar(T, objeto);
      cena.add(objeto);
      var camera = new T.PerspectiveCamera(32, LARGURA_DA_PREVIA / ALTURA_DA_PREVIA, quadro.raio / 100, quadro.raio * 30);
      // um pouco mais perto que o visor: na janelinha o objeto precisa encher o quadro (no cartão da IA a prévia é a arte toda: cabe inteiro)
      var inteira = caixasDoArquivo(url).some(function (caixa) { return caixa.closest(".ls-ac-card"); });
      apontarCamera(camera, quadro.alvo, VISTA_INICIAL, distanciaDaCamera(camera, quadro.raio) * (inteira ? 1 : 0.7));
      previas.desenhista.render(cena, camera);
      return previas.desenhista.domElement.toDataURL("image/webp", 0.82);
    } finally {
      descartar(objeto);
    }
  }
  function soltarDesenhista() {
    // a fila esvaziou: devolve o contexto WebGL (o visor tem o dele)
    setTimeout(function () {
      if (previas.pendentes || !previas.desenhista) return;
      previas.desenhista.dispose(); previas.desenhista.forceContextLoss(); previas.desenhista = null;
    }, 1500);
  }
  function pedirFoto(url) {
    if (!previas.pedidos[url]) {
      previas.pendentes += 1;
      var pedido = previas.fila.then(function () { return fotografar(url); });
      previas.pedidos[url] = pedido.then(function (foto) { guardarFoto(url, foto); return foto; }, function (erro) {
        if (!erro || !erro.grande) delete previas.pedidos[url]; // falha de rede: tenta de novo na próxima vez
        throw erro;
      });
      previas.fila = pedido.catch(function () {}).then(function () { previas.pendentes -= 1; if (!previas.pendentes) soltarDesenhista(); });
    }
    return previas.pedidos[url];
  }
  function tirarPrevia(caixa) {
    if (caixa.querySelector("img")) return; // outro cartão do mesmo arquivo já trouxe a foto
    caixa.classList.add("carregando");
    pedirFoto(caixa.dataset.previa3d).then(function () { caixa.classList.remove("carregando"); }, function (erro) {
      caixa.classList.remove("carregando");
      if (caixa.querySelector("img")) return;
      caixa.classList.add("sem-previa");
      caixa.title = erro && erro.grande ? "Arquivo grande para a prévia: abra em Ver em 3D e ela fica pronta" : "Sem prévia aqui: abra em Ver em 3D";
      if (!(erro && erro.grande)) console.warn("Prévia 3D:", caixa.dataset.previa3d, erro);
    });
  }
  if (window.LSPrevias3DObservador) { window.LSPrevias3DObservador.disconnect(); window.LSPrevias3DObservador = null; }
  function ligarPrevias(raiz) {
    raiz.querySelectorAll("[data-previa3d]").forEach(function (caixa) {
      if (!caixa.dataset.previa3d) return;
      var guardada = fotoGuardada(caixa.dataset.previa3d);
      if (guardada) { mostrarPrevia(caixa, guardada); return; }
      if (pouparDados) { caixa.title = "Economia de dados no aparelho: abra em Ver em 3D e a prévia fica pronta"; return; }
      if (!("IntersectionObserver" in window)) return;
      if (!window.LSPrevias3DObservador) {
        window.LSPrevias3DObservador = new IntersectionObserver(function (entradas, observador) {
          entradas.forEach(function (entrada) {
            if (!entrada.isIntersecting) return;
            observador.unobserve(entrada.target);
            tirarPrevia(entrada.target);
          });
        }, { rootMargin: "240px 0px" });
      }
      window.LSPrevias3DObservador.observe(caixa);
    });
  }
  ligarPrevias(document);

  function el(id) { return document.getElementById(id); }
  var bMedidas = el("visorMedir");
  bMedidas.addEventListener("click", function () { comMedidas = !comMedidas; bMedidas.setAttribute("aria-pressed", String(comMedidas)); if (motor) motor.repintar(); });
  el("modalVisor3d").addEventListener("hidden.bs.modal", function () { if (motor) { motor.parar(); motor = null; } });
  function ligacao(id, url) { var a = el(id); a.classList.toggle("d-none", !url); if (url) a.href = url; }

  window.LSObjetos3D = {
    carregar: carregar, previas: ligarPrevias,
    ver: function (o) {
      el("visorTitulo").textContent = o.nome;
      el("visorMedidas").textContent = o.medidas ? "Medidas: " + o.medidas + "." : "";
      ligacao("visorSite", o.urlSite); ligacao("visorEditar", o.editar); ligacao("visorUsar", o.usar); ligacao("visorJogar", o.jogoUrl);
      if (o.jogoUrl) el("visorJogar").lastChild.textContent = " Jogar a prévia do " + o.jogo;
      Painel.abrir("modalVisor3d");
      carregar(o.url).catch(function (erro) {
        console.error("Visor 3D:", erro);
        aviso.hidden = false; aviso.textContent = "Não deu para abrir o 3D aqui: " + (erro && erro.message ? erro.message : erro);
      });
    }
  };
});
