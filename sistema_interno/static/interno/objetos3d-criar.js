/* ======================================================================
   CRIAR OBJETO 3D de fotos, de um projeto ou de um arquivo, na tela Objetos 3D.

   A prévia vem do servidor como .glb (ação "gerar": nada é gravado) e abre no
   mesmo desenho do visor, na tela da janela. "Gravar" manda ESSE .glb, com os
   destinos: um ou vários brinquedos e/ou o projeto (core/modelo_fotos.py,
   core/conversor_3d.py, core/produtos_parecidos.py).

     LSAcervo3D.criar({ projeto } | { brinquedo })   abre a janela
   ====================================================================== */
LSTela.pronto(function () {
  "use strict";
  var formCriar = document.getElementById("formCriar3d");
  if (!formCriar || !window.LSObjetos3D) return;
  var carregar = window.LSObjetos3D.carregar, escolher = window.LSAcervo3D.escolher;
  var projetos = JSON.parse((document.getElementById("projetosDados") || { textContent: "[]" }).textContent || "[]");
  var el = function (id) { return document.getElementById(id); };
  var estado = { origem: "fotos", glb: null, url: "", info: null, motor: null, projeto: null, paralelo: "" };
  var PRECISAO = {
    paineis: '<i class="bi bi-bullseye"></i> <strong>Precisão dos Painéis:</strong> de frente e de cada lado é a própria foto, na medida informada. Nas diagonais aparecem os painéis em quina e o meio fica vazio. Ótimo para mostrar e para a Arena; não serve para medir peça por peça.',
    volume: '<i class="bi bi-bullseye"></i> <strong>Precisão do Volume:</strong> o contorno de cada vista fica certo, na medida, com erro de uma fatia (1/128 do lado maior: 3 cm num brinquedo de 4 m). Entre as vistas é sólido: vãos, redes e o miolo ficam cheios, e não se anda por dentro. Foto em perspectiva deforma o contorno: quanto mais de frente, melhor.',
    arquivo: '<i class="bi bi-bullseye"></i> <strong>Precisão do Arquivo 3D:</strong> exata. É a forma do arquivo ponto por ponto, só posta de pé no chão e no centro; tubos, redes e vãos ficam como no projeto. O tamanho vem da unidade (a do arquivo, a escolhida ou a altura informada).'
  };
  function modo() { var m = formCriar.querySelector('[name="modo"]:checked'); return m ? m.value : "paineis"; }
  function pintarPrecisao() {
    el("criarPrecisao").innerHTML = PRECISAO[estado.origem === "arquivo" ? "arquivo" : modo()];
    el("criarMedidasDica").textContent = estado.origem === "arquivo"
      ? "opcional: a altura informada ajusta a escala (o objeto não deforma)"
      : "o que faltar sai da proporção das fotos";
  }
  function escolherOrigem(origem) {
    estado.origem = origem;
    el("criarOrigem").value = origem;
    formCriar.querySelectorAll("[data-origem]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.origem === origem ? "true" : "false"); });
    formCriar.querySelectorAll("[data-painel-origem]").forEach(function (p) { p.hidden = p.dataset.painelOrigem !== origem; });
    el("criarModos").hidden = origem === "arquivo";
    pintarPrecisao();
    pintarOcr();
  }
  formCriar.querySelectorAll("[data-origem]").forEach(function (b) { b.addEventListener("click", function () { escolherOrigem(b.dataset.origem); }); });
  formCriar.querySelectorAll('[name="modo"]').forEach(function (r) { r.addEventListener("change", pintarPrecisao); });

  // as fotos de cada vista: a miniatura aparece no quadrinho
  formCriar.querySelectorAll(".ls-criar3d-vista input[type=file]").forEach(function (campo) {
    campo.addEventListener("change", function () {
      var caixa = campo.closest(".ls-criar3d-vista");
      var img = caixa.querySelector(".ls-criar3d-vista-img");
      var arquivo = campo.files && campo.files[0];
      caixa.classList.toggle("tem-foto", !!arquivo);
      if (!arquivo) { img.innerHTML = '<i class="bi bi-image"></i>'; return; }
      var foto = document.createElement("img"); foto.alt = ""; foto.src = URL.createObjectURL(arquivo);
      img.replaceChildren(foto);
      olharFoto(arquivo, caixa.dataset.vista, caixa);
    });
  });

  /* ---- AS MEDIDAS ESCRITAS NAS FOTOS (medidas-nas-fotos.js): cada foto escolhida é lida no
     navegador; as medidas achadas preenchem só os campos vazios (ou os que ela mesma
     preencheu) e a janela pergunta só o que faltar. Cada foto também é conferida (pequena,
     escura, borrada, fundo bagunçado) e o aviso aparece na própria vista. ---- */
  var NOMES_VISTA = { frente: "frente", direita: "lado direito", costas: "costas", esquerda: "lado esquerdo", cima: "de cima" };
  var lidas = {};          // vista/foto -> medidas achadas
  var lendo = 0;
  function metrosBr(v) { return (Math.round(v * 100) / 100).toFixed(2).replace(".", ","); }
  function pintarOcr() {
    var caixa = el("criarOcr");
    if (!window.LSMedidasNasFotos || estado.origem === "arquivo") { caixa.hidden = true; return; }
    var junto = { largura: null, profundidade: null, altura: null }, de = {};
    Object.keys(lidas).forEach(function (onde) {
      ["largura", "profundidade", "altura"].forEach(function (k) {
        var v = lidas[onde][k];
        if (v && (!junto[k] || v > junto[k])) { junto[k] = v; de[k] = onde; }
      });
    });
    // preenche: o campo vazio, ou o que a leitura já tinha preenchido (a pessoa digitou: fica)
    ["largura", "profundidade", "altura"].forEach(function (k) {
      var campo = formCriar.querySelector('[name="' + k + '"]');
      if (junto[k] && (!campo.value || campo.dataset.lido === "1")) {
        campo.value = metrosBr(junto[k]);
        campo.dataset.lido = "1";
        campo.classList.add("ls-criar3d-lido");
      }
    });
    var partes = [];
    ["largura", "profundidade", "altura"].forEach(function (k) {
      if (junto[k]) partes.push('<span class="ls-criar3d-lida"><b>' + k.charAt(0).toUpperCase() + k.slice(1) + "</b> " + metrosBr(junto[k]) + " m <small>(" + (NOMES_VISTA[de[k]] || de[k]) + ")</small></span>");
    });
    var faltam = ["largura", "profundidade", "altura"].filter(function (k) { return !formCriar.querySelector('[name="' + k + '"]').value; });
    var html = "";
    if (lendo) html += '<p class="ls-criar3d-ocr-lendo"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Lendo as medidas escritas nas fotos…</p>';
    if (partes.length) html += '<p class="ls-criar3d-ocr-achou"><i class="bi bi-magic" aria-hidden="true"></i> Achei nas fotos: ' + partes.join(" ") + ' <small>Confira antes de gerar.</small></p>';
    else if (!lendo && Object.keys(lidas).length) html += '<p class="ls-criar3d-ocr-nada"><i class="bi bi-search" aria-hidden="true"></i> Nenhuma medida escrita nas fotos.</p>';
    if (!lendo && faltam.length && Object.keys(lidas).length) {
      html += '<p class="ls-criar3d-ocr-falta"><i class="bi bi-question-circle" aria-hidden="true"></i> Falta' + (faltam.length > 1 ? "m" : "") + ": <b>" + faltam.join(", ") + "</b> — digite " + (faltam.length > 1 ? "as que souber" : "se souber") + "; o que ficar vazio sai da proporção das fotos.</p>";
      faltam.forEach(function (k) { formCriar.querySelector('[name="' + k + '"]').classList.add("ls-criar3d-falta"); });
    }
    caixa.innerHTML = html;
    caixa.hidden = !html;
  }
  formCriar.querySelectorAll(".ls-criar3d-medidas input").forEach(function (campo) {
    campo.addEventListener("input", function () { campo.dataset.lido = ""; campo.classList.remove("ls-criar3d-lido", "ls-criar3d-falta"); });
  });
  function olharFoto(fonte, onde, caixaDaVista) {
    if (!window.LSMedidasNasFotos || !fonte) return;
    // a conferência da foto: o aviso fica na própria vista
    if (caixaDaVista) {
      caixaDaVista.classList.remove("tem-aviso");
      caixaDaVista.removeAttribute("title");
      LSMedidasNasFotos.conferir(fonte).then(function (avisos) {
        if (!avisos.length) return;
        caixaDaVista.classList.add("tem-aviso");
        caixaDaVista.title = "Atenção: " + avisos.join("; ");
      }).catch(function () { /* sem conferir */ });
    }
    lendo++;
    pintarOcr();
    LSMedidasNasFotos.ler(fonte).then(function (r) {
      lidas[onde] = r.medidas;
    }).catch(function () { /* sem leitura: segue com o que a pessoa digitar */ }).then(function () {
      lendo--;
      pintarOcr();
    });
  }

  // ---- de um projeto: as fotos com a vista de cada uma, e o paralelo com a loja ----
  var OPCOES_VISTA = [["", "Não usar"], ["frente", "Frente"], ["direita", "Lado direito"], ["costas", "Costas"], ["esquerda", "Lado esquerdo"], ["cima", "De cima"]];
  function vistasEscolhidas() {
    var saida = {};
    el("criarFotosProjeto").querySelectorAll("input[data-foto]").forEach(function (s) { if (s.value) saida[s.dataset.foto] = s.value; });
    return saida;
  }
  function pintarSugestoes(dados) {
    var lista = el("criarSugestoes"); lista.innerHTML = "";
    estado.paralelo = dados.atual && dados.atual.produto ? String(dados.atual.produto) : "";
    var nenhum = document.createElement("li");
    nenhum.innerHTML = '<label class="ls-criar3d-sugestao ls-criar3d-sugestao--nenhum"><input type="radio" name="paralelo" value=""><span><strong>Nenhum</strong><small>é um projeto único, sem par na loja</small></span></label>';
    (dados.sugestoes || []).forEach(function (s) {
      var li = document.createElement("li");
      var rotulo = document.createElement("label"); rotulo.className = "ls-criar3d-sugestao";
      var radio = document.createElement("input"); radio.type = "radio"; radio.name = "paralelo"; radio.value = String(s.id);
      var foto = document.createElement("span"); foto.className = "ls-criar3d-sugestao-foto";
      if (s.capa) { var img = document.createElement("img"); img.src = s.capa; img.alt = ""; img.loading = "lazy"; foto.appendChild(img); } else { foto.innerHTML = '<i class="bi bi-image"></i>'; }
      var texto = document.createElement("span");
      var nome = document.createElement("strong"); nome.textContent = s.nome;
      var nota = document.createElement("em"); nota.className = "ls-criar3d-nota"; nota.textContent = s.nota + "%";
      nota.style.setProperty("--nota", s.nota + "%");
      var motivo = document.createElement("small"); motivo.textContent = (s.motivos || []).join(" · ") + (s.tem_3d ? " · já tem 3D" : "");
      texto.append(nome, nota, motivo);
      rotulo.append(radio, foto, texto); li.appendChild(rotulo); lista.appendChild(li);
    });
    lista.appendChild(nenhum);
    if (!(dados.sugestoes || []).length) {
      var vazio = document.createElement("li"); vazio.className = "small text-muted mb-1";
      vazio.textContent = "Nada parecido no catálogo: pelo nome, pela descrição e pelas medidas, este projeto não tem par na loja.";
      lista.insertBefore(vazio, lista.firstChild);
    }
    lista.querySelectorAll('[name="paralelo"]').forEach(function (r) {
      r.checked = r.value === estado.paralelo;
      r.addEventListener("change", function () { estado.paralelo = r.value; });
    });
    el("criarParalelo").hidden = false;
  }
  function carregarProjeto(id) {
    estado.projeto = null;
    el("criarFotosProjeto").innerHTML = "";
    el("criarParalelo").hidden = true;
    if (!id) return Promise.resolve();
    el("criarFotosProjeto").innerHTML = '<p class="small text-muted mb-0"><i class="bi bi-hourglass-split"></i> Buscando as fotos e comparando com a loja…</p>';
    var dados = new FormData(); dados.set("action", "projeto_dados"); dados.set("projeto", id);
    dados.set("csrfmiddlewaretoken", formCriar.querySelector("[name=csrfmiddlewaretoken]").value);
    return fetch(formCriar.getAttribute("action"), { method: "POST", body: dados, headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin" })
      .then(function (r) { return r.json(); })
      .then(function (json) {
        if (json.status !== "sucesso") throw new Error(json.msg || "Não deu para abrir o projeto.");
        estado.projeto = json;
        var caixa = el("criarFotosProjeto"); caixa.innerHTML = "";
        if (!json.fotos.length) caixa.innerHTML = '<p class="small text-warning mb-0">Este projeto não tem fotos: cadastre as fotos em Projetos, ou use "Fotos e medidas".</p>';
        json.fotos.forEach(function (f) {
          var item = document.createElement("div"); item.className = "ls-criar3d-foto-projeto";
          var img = document.createElement("img"); img.src = f.url; img.alt = f.legenda || ""; img.loading = "lazy";
          var sel = document.createElement("input"), fichas = document.createElement("div"); sel.type = "hidden"; sel.dataset.foto = String(f.id); sel.value = f.vista || "";
          fichas.className = "ls-ac-opcoes ls-ac-opcoes--fichas"; fichas.setAttribute("role", "group"); fichas.setAttribute("aria-label", "Vista da foto " + (f.legenda || f.id));
          OPCOES_VISTA.forEach(function (o) { var b = document.createElement("button"); b.type = "button"; b.textContent = o[1]; b.setAttribute("aria-pressed", String(sel.value === o[0])); b.addEventListener("click", function () { sel.value = o[0]; Array.prototype.forEach.call(fichas.children, function (q) { q.setAttribute("aria-pressed", String(q === b)); }); item.classList.toggle("usada", !!sel.value); }); fichas.appendChild(b); });
          item.classList.toggle("usada", !!sel.value);
          item.append(img, sel, fichas);
          if (f.legenda) { var leg = document.createElement("small"); leg.textContent = f.legenda; item.appendChild(leg); }
          caixa.appendChild(item);
        });
        ["largura", "profundidade", "altura"].forEach(function (chave) {
          var campo = formCriar.querySelector('[name="' + chave + '"]');
          if (json.medidas && json.medidas[chave] && !campo.value) campo.value = String(json.medidas[chave]).replace(".", ",");
        });
        escolher("criarDestinoProjeto", id);
        // as fotos do projeto também são lidas (as plantas com as cotas costumam vir junto)
        lidas = {};
        (json.fotos || []).slice(0, 8).forEach(function (f) { olharFoto(f.url, f.legenda || ("foto " + f.id), null); });
        pintarSugestoes(json);
      })
      .catch(function (erro) { el("criarFotosProjeto").innerHTML = ""; Painel.erro("criarErro", erro.message); });
  }
  el("criarProjeto").addEventListener("change", function () { Painel.erro("criarErro", ""); carregarProjeto(this.value); });

  el("criarSoParalelo").addEventListener("click", function () {
    var botao = this;
    if (!estado.projeto) return;
    var dados = new FormData(); dados.set("action", "projeto_paralelo"); dados.set("projeto", el("criarProjeto").value); dados.set("produto", estado.paralelo || "");
    dados.set("csrfmiddlewaretoken", formCriar.querySelector("[name=csrfmiddlewaretoken]").value);
    botao.disabled = true;
    fetch(formCriar.getAttribute("action"), { method: "POST", body: dados, headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin" })
      .then(function (r) { return r.json(); })
      .then(function (json) { if (json.status !== "sucesso") throw new Error(json.msg); Painel.aviso(json.msg, "ok"); })
      .catch(function (erro) { Painel.erro("criarErro", erro.message || "Não deu para guardar."); })
      .then(function () { botao.disabled = false; });
  });

  // ---- a prévia ----
  function limparPrevia() {
    if (estado.motor) { estado.motor.parar(); estado.motor = null; }
    if (estado.url) { URL.revokeObjectURL(estado.url); estado.url = ""; }
    estado.glb = null; estado.info = null;
    el("criarDestino").hidden = true;
    el("criarInfo").textContent = ""; el("criarAvisos").innerHTML = "";
  }
  function mb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function medidasTexto(m) { return m && m.length === 3 ? m[1].toFixed(2).replace(".", ",") + " m de largura × " + m[2].toFixed(2).replace(".", ",") + " m de profundidade × " + m[0].toFixed(2).replace(".", ",") + " m de altura" : ""; }
  function validar() {
    if (estado.origem === "fotos" && !(formCriar.querySelector('[name="foto_frente"]').files || []).length) return "Escolha pelo menos a foto da FRENTE.";
    if (estado.origem === "projeto") {
      if (!el("criarProjeto").value) return "Escolha o projeto.";
      var vistas = vistasEscolhidas(), usadas = Object.keys(vistas).map(function (k) { return vistas[k]; });
      if (usadas.indexOf("frente") < 0) return "Marque qual foto do projeto é a FRENTE.";
      if (usadas.length !== new Set(usadas).size) return "Duas fotos com a mesma vista: deixe uma só em cada.";
    }
    if (estado.origem === "arquivo" && !(el("criarArquivo3d").files || []).length) return "Escolha o arquivo 3D.";
    return null;
  }
  el("criarGerar").addEventListener("click", function () {
    var botao = this, problema = validar();
    Painel.erro("criarErro", problema || "");
    if (problema) return;
    el("criarVistas").value = JSON.stringify(vistasEscolhidas());
    var dados = new FormData(formCriar);
    dados.set("action", "gerar");
    // só vai o que a origem usa (as fotos não sobem junto com o arquivo 3D, e vice-versa)
    if (estado.origem !== "fotos") ["frente", "direita", "costas", "esquerda", "cima"].forEach(function (v) { dados.delete("foto_" + v); });
    if (estado.origem !== "arquivo") dados.delete("arquivo3d");
    dados.delete("brinquedos");
    limparPrevia();
    botao.disabled = true;
    botao.innerHTML = '<span class="spinner-border spinner-border-sm"></span> ' + (estado.origem === "arquivo" ? "Convertendo…" : "Recortando as fotos e montando…");
    el("criarAviso").hidden = false; el("criarAviso").textContent = estado.origem === "arquivo" ? "Lendo e convertendo o arquivo (os grandes levam alguns segundos)…" : "Recortando o fundo e montando o objeto…";
    fetch(formCriar.getAttribute("action"), { method: "POST", body: dados, headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin" })
      .then(function (resposta) {
        var tipo = resposta.headers.get("Content-Type") || "";
        if (tipo.indexOf("model/gltf-binary") !== 0) {
          return resposta.json().catch(function () { return null; }).then(function (json) {
            throw new Error((json && json.msg) || "O servidor não conseguiu montar o objeto (" + resposta.status + ").");
          });
        }
        var info = {};
        try { info = JSON.parse(resposta.headers.get("X-Objeto3D-Info") || "{}"); } catch (e) { info = {}; }
        return resposta.blob().then(function (blob) { return { blob: blob, info: info }; });
      })
      .then(function (r) {
        estado.glb = r.blob; estado.info = r.info;
        estado.url = URL.createObjectURL(r.blob);
        return carregar(estado.url, { tela: el("criarTela"), aviso: el("criarAviso"), cores: el("criarCores") }).then(function (m) {
          estado.motor = m;
          var partes = [];
          var med = medidasTexto(r.info.medidas); if (med) partes.push(med);
          if (r.info.triangulos) partes.push(Number(r.info.triangulos).toLocaleString("pt-BR") + " triângulos");
          if (r.info.unidade) partes.push("unidade: " + r.info.unidade);
          if (r.info.vistas) partes.push("vistas: " + r.info.vistas.join(", "));
          partes.push(mb(r.info.tamanho || r.blob.size));
          el("criarInfo").textContent = partes.join(" · ");
          var avisos = el("criarAvisos"); avisos.innerHTML = "";
          (r.info.avisos || []).forEach(function (a) { var li = document.createElement("li"); li.textContent = a; avisos.appendChild(li); });
          el("criarDestino").hidden = false;
          if (estado.origem === "projeto") escolher("criarDestinoProjeto", el("criarProjeto").value);
        });
      })
      .catch(function (erro) {
        console.error("Criar 3D:", erro);
        el("criarAviso").hidden = false; el("criarAviso").textContent = "Sem prévia: " + (erro.message || erro);
        Painel.erro("criarErro", erro.message || String(erro));
      })
      .then(function () { botao.disabled = false; botao.innerHTML = '<i class="bi bi-magic"></i> Gerar de novo'; });
  });

  // ---- gravar ----
  el("criarBuscaBrinquedo").addEventListener("input", function () {
    var termo = this.value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    el("criarBrinquedos").querySelectorAll("[data-busca]").forEach(function (item) {
      item.hidden = !!termo && item.dataset.busca.indexOf(termo) < 0 && !item.querySelector("input").checked;
    });
  });
  el("criarSalvar").addEventListener("click", function () {
    var botao = this;
    if (!estado.glb) { Painel.erro("criarErro", "Gere a prévia antes de gravar."); return; }
    var marcados = Array.prototype.map.call(el("criarBrinquedos").querySelectorAll("input:checked"), function (c) { return c.value; });
    var projeto = el("criarDestinoProjeto").value;
    if (!marcados.length && !projeto) { Painel.erro("criarErro", "Escolha onde o objeto vai: um ou mais brinquedos e/ou o projeto."); return; }
    var dados = new FormData();
    dados.set("csrfmiddlewaretoken", formCriar.querySelector("[name=csrfmiddlewaretoken]").value);
    dados.set("action", "gerado_salvar");
    dados.set("arquivo", estado.glb, "objeto-3d.glb");
    marcados.forEach(function (id) { dados.append("brinquedos", id); });
    if (projeto) {
      dados.set("projeto", projeto);
      if (estado.origem === "projeto" && projeto === el("criarProjeto").value && estado.projeto) dados.set("produto", estado.paralelo || "");
    }
    if (el("criarArena").checked) dados.set("exibir_na_arena", "on");
    dados.set("origem", estado.origem);
    dados.set("modo", estado.origem === "arquivo" ? "arquivo" : modo());
    botao.disabled = true; botao.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Gravando…';
    fetch(formCriar.getAttribute("action"), { method: "POST", body: dados, headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin" })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (json) {
        if (!json || json.status !== "sucesso") throw new Error((json && json.msg) || "Não deu para gravar agora.");
        Painel.aviso(json.msg, "ok");
        Painel.fechar("modalCriar3d");
        setTimeout(function () { location.reload(); }, 900);
      })
      .catch(function (erro) { Painel.erro("criarErro", erro.message); })
      .then(function () { botao.disabled = false; botao.innerHTML = '<i class="bi bi-cloud-check"></i> Gravar o objeto 3D'; });
  });

  /** `op`: { projeto } já abre nas fotos dele; { brinquedo } já deixa marcado para quem é. */
  function abrirCriar(op) {
    op = op || {};
    Painel.erro("criarErro", "");
    limparPrevia();
    el("criarAviso").hidden = false;
    el("criarAviso").innerHTML = '<i class="bi bi-arrow-repeat"></i> A prévia aparece aqui, girando. Nada é gravado antes de você confirmar.';
    escolherOrigem(op.projeto ? "projeto" : op.brinquedo ? "fotos" : estado.origem);
    if (op.brinquedo) el("criarBrinquedos").querySelectorAll("input").forEach(function (c) { c.checked = c.value === String(op.brinquedo); if (c.checked) c.closest("label").parentNode.prepend(c.closest("label")); });
    Painel.abrir("modalCriar3d");
    if (op.projeto) { escolher("criarProjeto", op.projeto); carregarProjeto(String(op.projeto)); }
  }
  window.LSAcervo3D.criar = abrirCriar;
  document.querySelectorAll("[data-criar3d]").forEach(function (b) { b.addEventListener("click", function () { abrirCriar(); }); });
  el("modalCriar3d").addEventListener("hidden.bs.modal", function () { if (estado.motor) { estado.motor.parar(); estado.motor = null; } });
  pintarPrecisao();
});
