/* ======================================================================
   A LUZ DE APRESENTAÇÃO do Arquiteto 3D: o que faz a cena encher os olhos.

     * reflexo do piso: a sala é desenhada de cabeça para baixo e o piso
       mostra essa imagem borrada, mais forte de longe (como piso polido);
     * oclusão (GTAO): a sombra suave nos cantos e embaixo das coisas;
     * brilho (bloom): só o que é luz de verdade (LED, letreiro, vitrine);
     * acabamento: cor viva (tom neutro, que não lava o laranja nem o
       vermelho), contraste, vinheta e um grão que tira a faixa do degradê.

   Três níveis: 2 = tudo, 1 = brilho e reflexo, 0 = desenho direto. O
   `automatico` mede o tempo do quadro: mexendo, cai de nível se a placa
   não aguenta; parado, desenha um quadro no nível mais alto.
   ====================================================================== */
export async function carregarEfeitos(pasta) {
  const n = ["EffectComposer", "RenderPass", "ShaderPass", "UnrealBloomPass", "OutputPass", "GTAOPass"], m = await Promise.all(n.map((k) => import(pasta + k + ".js")));
  return Object.fromEntries(n.map((k, i) => [k, m[i][k]]));
}

/** As luzes da cena: tom quase neutro (a cor é do tema), o apoio batendo nas paredes para elas não ficarem apagadas perto do piso, a sala escura com sol bastante para o brinquedo aparecer. */
export const LUZES = { ceu: ["#ffffff", "#a79f99"], sol: "#fff3e2", apoio: "#e6ecff", clara: { ceu: 0.74, sol: 1.46, apoio: 0.86, estudio: 0.5 }, escura: { ceu: 0.6, sol: 1.24, apoio: 0.52, estudio: 0.5 } };
/** O ambiente que as peças brilhantes refletem: um estúdio com faixas de luz no teto e nas laterais, uma quente e uma fria. */
export function estudio(T, renderer) {
  const c = new T.Scene(), caixa = new T.BoxGeometry(), pl = (cor, forca, x, y, z, a, b, d) => { const m = new T.Mesh(caixa, new T.MeshBasicMaterial({ color: new T.Color(cor).multiplyScalar(forca) })); m.position.set(x, y, z); m.scale.set(a, b, d); c.add(m); };
  const sala = new T.Mesh(new T.BoxGeometry(24, 12, 24), new T.MeshBasicMaterial({ color: "#88837f", side: T.BackSide })); sala.position.y = 4; c.add(sala);
  pl("#5d5854", 1, 0, -1.9, 0, 24, 0.1, 24);
  for (let i = -2; i <= 2; i++) pl("#fff8ee", 10, i * 4, 9.7, 0, 1.1, 0.1, 15);
  pl("#ffd9a8", 4, -11.7, 4, 0, 0.1, 5, 7); pl("#dfe9ff", 3.2, 11.7, 4.5, 2, 0.1, 5, 5); pl("#ffe6c4", 3, 0, 4, 11.7, 9, 4, 0.1);
  const pm = new T.PMREMGenerator(renderer), t = pm.fromScene(c, 0.025).texture; pm.dispose(); return t;
}

const ACABAMENTO = {
  name: "acabamento", uniforms: { tDiffuse: { value: null }, vinheta: { value: 0.32 }, vivo: { value: 1.08 }, contraste: { value: 1.05 }, branco: { value: 1 }, tempo: { value: 0 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float vinheta, vivo, contraste, branco, tempo; varying vec2 vUv;
    float grao(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + tempo) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); c.rgb = mix(vec3(l), c.rgb, vivo); c.rgb = ((c.rgb - 0.5) * contraste + 0.5) / branco; vec2 q = vUv - 0.5; c.rgb *= 1.0 - vinheta * smoothstep(0.32, 0.82, length(q)); c.rgb += (grao(gl_FragCoord.xy) - 0.5) / 160.0; gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0), 1.0); }`,
};

/** O reflexo do piso. `piso(m)` liga a malha do piso; `desenhar(camera)` atualiza a imagem refletida. */
export function criarReflexo(T, renderer, cena) {
  const alvo = new T.WebGLRenderTarget(512, 512, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, samples: 0 }), cam = new T.PerspectiveCamera(), u = { tReflexo: { value: alvo.texture }, mReflexo: { value: new T.Matrix4() }, forcaReflexo: { value: 0 } }, pisos = new Set(), meia = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), virar = new T.Matrix4().makeScale(1, -1, 1);
  function piso(m) {
    pisos.add(m); const mat = m.material; if (mat.userData.reflexo) return; mat.userData.reflexo = 1;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform mat4 mReflexo; varying vec4 vReflexo;").replace("#include <project_vertex>", "#include <project_vertex>\nvReflexo = mReflexo * modelMatrix * vec4(transformed, 1.0);");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tReflexo; uniform float forcaReflexo; varying vec4 vReflexo;").replace("#include <opaque_fragment>", `
        if (forcaReflexo > 0.0) { vec2 q = vReflexo.xy / vReflexo.w; vec3 r = vec3(0.0); float raio = 0.006, soma = 0.0; for (int i = 0; i < 9; i++) { float a = float(i) * 2.39996, d = sqrt(float(i) / 9.0); vec2 o = vec2(cos(a), sin(a) * 1.8) * d * raio; float w = 1.0 - d * 0.5; r += textureLod(tReflexo, clamp(q + o, 0.002, 0.998), 2.2).rgb * w; soma += w; } r = min(r / soma, vec3(3.0));
          float f = pow(1.0 - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0.0, 1.0), 2.2); outgoingLight = mix(outgoingLight, r, clamp((0.1 + 0.62 * f) * forcaReflexo, 0.0, 0.8)); }
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => "piso-reflexo"; mat.needsUpdate = true;
  }
  const n = new T.Vector3(0, 1, 0), v = new T.Vector3(), olha = new T.Vector3(), cima = new T.Vector3();
  function desenhar(camera, w, h, esconder = []) {
    for (const m of [...pisos]) if (!m.parent) pisos.delete(m); if (!pisos.size || !camera.isPerspectiveCamera || camera.position.y < 0.02) { u.forcaReflexo.value = 0; return; }
    alvo.setSize(Math.max(64, w), Math.max(64, h)); camera.updateMatrixWorld();
    v.setFromMatrixPosition(camera.matrixWorld); olha.set(0, 0, -1).transformDirection(camera.matrixWorld); cima.set(0, 1, 0).transformDirection(camera.matrixWorld); cam.position.set(v.x, -v.y, v.z); olha.reflect(n); cima.reflect(n); cam.up.copy(cima); cam.lookAt(v.x + olha.x, -v.y + olha.y, v.z + olha.z); cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix); cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse); void virar;
    u.mReflexo.value.copy(meia).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const some = [...pisos, ...esconder].filter((m) => m.visible); some.forEach((m) => { m.visible = false; }); const f = u.forcaReflexo.value; u.forcaReflexo.value = 0; const antes = renderer.getRenderTarget(), au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(alvo); renderer.clear(); renderer.render(cena, cam); renderer.setRenderTarget(antes); renderer.shadowMap.autoUpdate = au; some.forEach((m) => { m.visible = true; }); u.forcaReflexo.value = f;
  }
  return { piso, desenhar, forca(x) { u.forcaReflexo.value = x; }, soltar() { alvo.dispose(); } };
}

/** O caminho da imagem: { nivel, tamanho(w, h, dpr), desenhar(camera), reflexo }. */
export function criarLuz(T, E, renderer, cena, { esconder = () => [] } = {}) {
  const alvo = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, samples: 4 }), comp = new E.EffectComposer(renderer, alvo), reflexo = criarReflexo(T, renderer, cena), cam0 = new T.PerspectiveCamera(), base = new E.RenderPass(cena, cam0), ao = new E.GTAOPass(cena, cam0, 8, 8), bloom = new E.UnrealBloomPass(new T.Vector2(8, 8), 0.42, 0.5, 1.55), saida = new E.OutputPass(), fim = new E.ShaderPass(ACABAMENTO);
  ao.updateGtaoMaterial({ radius: 0.42, distanceExponent: 1.4, thickness: 0.9, scale: 1.15, samples: 12, distanceFallOff: 0.8, screenSpaceRadius: false }); ao.updatePdMaterial({ lumaPhi: 2.2, depthPhi: 2, normalPhi: 3, radius: 8, radiusExponent: 1.4, rings: 2.5, samples: 16 }); ao.blendIntensity = 0.92;
  // a rede, o vidro, o brilho e o que pedir (`semCanto`) somem do mapa de profundidade: senão a sombra sairia num plano cheio na frente de tudo
  // (o borrão junta amostras de brilho parecido: com `lumaPhi` alto o próprio chuvisco se salvava dele)
  const guardados = []; ao.overrideVisibility = () => { guardados.length = 0; cena.traverse((m) => { const mt = m.material; if (!m.visible || !mt) return; const mats = Array.isArray(mt) ? mt : [mt]; if (m.isPoints || m.isLine || m.userData.semCanto || (!m.userData.comCanto && mats.some((q) => q.transparent || q.alphaTest > 0))) { guardados.push(m); m.visible = false; } }); }; ao.restoreVisibility = () => { guardados.forEach((m) => { m.visible = true; }); };
  for (const p of [base, ao, bloom, saida, fim]) comp.addPass(p);
  let nivel = 2, W = 8, H = 8;
  function tamanho(w, h, dpr) { W = w; H = h; comp.setPixelRatio(dpr); comp.setSize(w, h); const q = dpr > 1.4 ? 0.6 : 1.25; ao.setSize(Math.round(w * dpr * q), Math.round(h * dpr * q)); } // mais fina que a tela comum: a quina deixa de sair serrilhada
  function desenhar(camera, n = nivel) {
    reflexo.forca(n >= 1 ? 1 : 0); if (n >= 1) reflexo.desenhar(camera, Math.round(W * 0.75), Math.round(H * 0.75), esconder());
    if (n <= 0) { renderer.render(cena, camera); return; }
    base.camera = ao.camera = camera; ao.enabled = n >= 2 && camera.isPerspectiveCamera; fim.uniforms.vinheta.value = camera.isPerspectiveCamera && !api.semVinheta ? 0.32 : 0; fim.uniforms.tempo.value = 0.37; comp.render();
  }
  const api = { semVinheta: false, reflexo, tamanho, desenhar, bloom, ao, acabamento: fim.uniforms, get nivel() { return nivel; }, set nivel(v) { nivel = v; }, soltar() { comp.dispose(); alvo.dispose(); reflexo.soltar(); } };
  return api;
}
