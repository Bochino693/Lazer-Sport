/* ======================================================================
   O TELÃO DO SWISH ARENA, a cesta do parque de trampolins.

   No parque, toda cesta é o Swish Arena: a tela deitada na parede com uma
   partida de verdade rolando, e o aro de ferro na frente dela, bem em cima
   da cesta que o jogo desenha. Quem enterra vê a jogada acontecer na tela.
   (As máquinas de basquete do catálogo são outra coisa: cada uma é a dela,
   em maquinas3d.js.)

   A medida e o lugar são de parque.js (medidasDoTelao). As imagens saem do jogo do site por ferramentas/tela_do_swish/filmar.js.

     criarTelao(T, h).tela(l)      -> a imagem viva, l de largura, em 16:9,
                                      com o MEIO DO ARO DO JOGO na origem
     criarTelao(T, h).letreiro(l)  -> o letreiro aceso SWISH ARENA (4:1)
     esquecerTelao()               -> o navegador apagou as pinturas

   `userData.espera` da peça avisa quando as imagens chegaram.
   ====================================================================== */
import { folego, encolher } from "./folego.js";
import { insistir, registrar } from "./pinturas.js";
import { filmar } from "./vida.js";
import { CESTA_NA_TELA, MOLDURA_DO_TELAO } from "./parque.js";

const PASTA = new URL("./maquinas/swish-arena/", import.meta.url).href, VERSAO = "1";

/** O filme: `tira` e `parada` são [colunas, linhas] das imagens; no fim do roteiro a marca fica quase um segundo na tela, e a partida recomeça. */
export const SWISH = { cor: "#160a35", led: "#ff7a1a", tira: [5, 8], parada: [2, 2], fps: 10, roteiro: [...Array.from({ length: 39 }, (_, i) => i), ...Array(8).fill(39)] };
const PROPORCAO = 9 / 16, MOLDURA = MOLDURA_DO_TELAO;

const imagens = new Map();
/** `inteira`: a imagem que não encolhe no aparelho leve (a tira de quadros já tem a versão menor dela). */
function imagem(T, nome, inteira = false) {
  if (!imagens.has(nome)) {
    const c = document.createElement("canvas"); c.width = c.height = 2; const g = c.getContext("2d"); g.fillStyle = SWISH.cor; g.fillRect(0, 0, 2, 2);
    const t = registrar(new T.Texture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
    t.userData.espera = insistir(() => new T.ImageLoader().loadAsync(`${PASTA}${nome}.webp?v=${VERSAO}`), 5).then((im) => { t.dispose(); t.image = im; if (folego.leve && !inteira) encolher(t, folego.adesivo); t.needsUpdate = true; t.userData.chegou = true; }).catch(() => {});
    imagens.set(nome, t);
  }
  return imagens.get(nome);
}
export function esquecerTelao() { imagens.clear(); }

export function criarTelao(T, h) {
  const { material, malha, caixa } = h; let vidro = null, placa = null;
  const acesa = (t, nome, f = 1.6) => new T.MeshStandardMaterial({ color: "#0c0d11", map: t, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: f, roughness: 0.24, envMapIntensity: 0.45, name: nome });
  /** Um material só para todas as telas da sala; a tira de quadros só é pedida quando a primeira começa a passar. */
  const doJogo = () => {
    if (vidro) return vidro; let filme = null;
    vidro = filmar(acesa(imagem(T, "parada"), "tela do Swish Arena"), { ...SWISH, roda: () => { if (!filme) filme = acesa(imagem(T, folego.leve ? "tela-leve" : "tela", true), "tela do Swish Arena"); return filme.map.userData.chegou ? filme : null; } }); return vidro;
  };
  const fio = (l, a, z, cor) => { const m = material(cor, { emissive: cor, emissiveIntensity: 1.3 }), e = 0.012; return [[l, e, 0, a / 2], [l, e, 0, -a / 2], [e, a, l / 2, 0], [e, a, -l / 2, 0]].map(([w, q, x, y]) => { const b = malha(caixa(w, q, 0.006), m); b.position.set(x, y, z); b.castShadow = false; return b; }); };
  return {
    tela(l, cor = SWISH.led) {
      const a = l * PROPORCAO, g = new T.Group(), y = (CESTA_NA_TELA.y - 0.5) * a, corpo = malha(caixa(l + 2 * MOLDURA, a + 2 * MOLDURA, 0.05), material("#101216", { roughness: 0.4 })), m = doJogo(), dela = malha(new T.PlaneGeometry(l, a), m), viva = new T.Group();
      corpo.position.set(0, y, -0.025); dela.castShadow = false; viva.add(dela); viva.position.set(0, y, 0.004); viva.userData.vida = { t: "tela" }; g.add(corpo, viva); for (const b of fio(l + MOLDURA, a + MOLDURA, 0.003, cor)) { b.position.y += y; g.add(b); }
      g.userData.espera = m.map.userData.espera; return g;
    },
    letreiro(l) {
      const a = l / 4, g = new T.Group(), t = imagem(T, "letreiro"); if (!placa) placa = acesa(t, "letreiro do Swish Arena", 1.1);
      const corpo = malha(caixa(l + 0.04, a + 0.04, 0.06), material("#101216", { roughness: 0.4 })), f = malha(new T.PlaneGeometry(l, a), placa); corpo.position.z = -0.03; f.position.z = 0.003; f.castShadow = false; g.add(corpo, f, ...fio(l + 0.03, a + 0.03, 0.002, SWISH.led)); g.userData.espera = t.userData.espera; return g;
    },
  };
}
