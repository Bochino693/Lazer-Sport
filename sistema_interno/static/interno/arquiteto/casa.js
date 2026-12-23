/* ======================================================================
   O JEITO DA CASA no Arquiteto 3D: os brinquedos sob medida como a fábrica
   faz, e os temas (cores, piso e mural).

   Só cálculo, sem three.js (os desenhos: arquiteto/desenhos.js).

   AS MEDIDAS vêm do projeto de 10 x 2 m que o dono mandou em .3ds:
   módulo de 1,077 m de eixo a eixo, coluna de 12 cm e travessa de 10 cm (já
   com a espuma), fileira de 1,07 m de fundo, andares a 0,12, 1,11 e 2,10 m
   e o topo a 3,19 m; e, para a torre, do .3ds de 4,70 x 2,20 m com 4 m de
   altura: módulo de 1,065 m, fileira de 1,10 m, travessas a 0,35, 1,32,
   2,28, 3,24 e 4,20 m (passo de 0,963), coluna de 1,30 m embaixo e de
   0,97 m por andar, emendada no eixo da travessa. Dos outros projetos saiu O QUE a
   casa põe: o brinquedão em linha encostado na parede (piscina com o
   tobogã, torre, sacos, rampa de rolos, roda, ondas, cama elástica na
   ponta), a ilha de camas e piscina de cubos, o faz de conta (mercadinho,
   oficina, cozinha), o piso em ondas e o mural. Nenhum personagem de
   terceiros é desenhado aqui: arte licenciada é do cliente.

   Devolve as peças no formato do "Montar em 3D" ({ tipo, p, r, d, cor,
   cor2 }) e os `modulos` (o nome e o retângulo de cada um), que as pranchas
   do projeto de execução cotam.
   ====================================================================== */
import { sorteio } from "./motor.js";
import { montarBlocos, montarOMundo, montarOParque } from "./blocos.js";

export const PADRAO = { coluna: 0.12, travessa: 0.1, modulo: 1.077, fileira: 1.07, andares: [0.12, 1.11, 2.1], guarda: 1.09, degrau: 0.45 };
const a3 = (v) => Math.round(v * 1000) / 1000;
const cm = (v) => (Math.round(v * 100) / 100).toFixed(2).replace(".", ",");

/* ---------------------------------------------------------------- os temas */
export const TEMAS = {
  moderno: { nome: "Moderno preto e laranja", mural: "", cor: "#f28c1e", paredes: ["#d9c3a8", "#d9c3a8", "#e6d6c0", "#e6d6c0"], piso: { cor: "#8b8a8c", cor2: "#a49f9b", ondas: false },
    casa: { parque: ["#8f8bd6", "#f28c1e", "#f4f1ea", "#ffb13d", "#3a3d45", 0], coluna: "#17191e", travessa: "#17191e", pisos: ["#f28c1e", "#ffb13d", "#f28c1e"], espuma: ["#f28c1e", "#f4f1ea", "#ffb13d", "#8f8bd6"], toboga: "#f1dcc3", saia: ["#17191e", "#f28c1e"], roda: "#f28c1e" } },
  colorido: { nome: "Colorido", mural: "", cor: "#2563eb", paredes: ["#cfe3f7", "#cfe3f7", "#eef4fa", "#eef4fa"], piso: { cor: "#b9bfc6", cor2: "#8fb7de" },
    casa: { parque: ["#2458d3", "#e6258c", "#ffe01b", "#ff7a1a", "#30343c", 0], coluna: "#2458d3", travessa: "#2458d3", pisos: ["#f58220", "#f58220", "#ffd21f"], espuma: ["#e6258c", "#ffe01b", "#2458d3", "#ff7a1a"], toboga: "#ff8a1f", tubos: ["#ff8a1f", "#f04fb0"], saia: ["#2458d3", "#f58220"], roda: "#ffe01b", painel: "#f04fb0", painel2: "#f58220", janela: "#ffe01b", escorregador: "#ff8a1f", escorregador2: "#ffe01b", degrau: "#ffe01b" } },
  preto: { nome: "Preto com neon", mural: "", cor: "#e91e1e", paredes: ["#8c9096", "#8c9096", "#b9bdc2", "#b9bdc2"], piso: { cor: "#b99f7e", cor2: "#2f5597", ondas: false },
    casa: { parque: ["#1f6fd6", "#f01fb8", "#e8e21a", "#e91e1e", "#1d1f25", 0.12], coluna: "#25282e", travessa: "#25282e", pisos: ["#e31b14", "#e8e21a", "#e31b14"], espuma: ["#f01fb8", "#e8e21a", "#1f6fd6", "#f01fb8"], toboga: "#e8e21a", tubos: ["#e8e21a", "#f01fb8"], saia: ["#17191d", "#e31b14"], roda: "#e8e21a", painel: "#4b4f57", painel2: "#f01fb8", janela: "#e8e21a", aro: "#f01fb8", bolas: ["#7be01b", "#f01fb8"], degrau: "#7be01b", escorregador: "#1f6fd6", tapete: "#e31b14" } },
  circo: { nome: "Preto colorido", mural: "", cor: "#1d1fd8", paredes: ["#e9e4da", "#e9e4da", "#f6f3ed", "#f6f3ed"], piso: { cor: "#d8b98c", cor2: "#c9a877", ondas: false },
    casa: { parque: ["#1d1fd8", "#e3141b", "#d6e021", "#f0641a", "#33363e", 0], coluna: "#272a30", travessa: "#272a30", pisos: ["#1a12d6", "#e3e619", "#e3e619"], espuma: ["#f0641a", "#d6e021", "#e3141b", "#2a9fe8"], toboga: "#d81118", tubos: ["#d81118", "#d6e021", "#0a6fe0"], saia: ["#1c1e22", "#d81118"], roda: "#d6e021", painel: "#1c1e22", painel2: "#c40f16", janela: "#d6e021", tapete: "#d81118", degrau: "#d81118" } },
  branco: { nome: "Branco colorido", mural: "", cor: "#22b8e6", paredes: ["#dfe9ef", "#dfe9ef", "#f5f8fa", "#f5f8fa"], piso: { cor: "#c9ced3", cor2: "#8fcf9a" },
    casa: { parque: ["#22b8e6", "#ff5fa8", "#ffd400", "#7ed321", "#5b626d", 0], coluna: "#f2f4f6", travessa: "#f2f4f6", pisos: ["#22b8e6", "#ff5fa8", "#7ed321"], espuma: ["#ffd400", "#22b8e6", "#ff5fa8", "#7ed321"], toboga: "#f7f8fa", tubos: ["#f7f8fa"], saia: ["#22b8e6", "#ff5fa8"], roda: "#ffd400", painel: "#ff5fa8", painel2: "#22b8e6", janela: "#ffd400", tapete: "#ff5fa8", degrau: "#ffd400" } },
  uva: { nome: "Roxo e verde", mural: "", cor: "#5b12a8", paredes: ["#2aa9e8", "#2aa9e8", "#bfe6fb", "#bfe6fb"], piso: { cor: "#4d7a3f", cor2: "#c9bfe0" },
    casa: { parque: ["#5b12a8", "#8af0a0", "#ffe01b", "#a5cf3a", "#2c2540", 0], coluna: "#5a0fa6", travessa: "#a5cf3a", pisos: ["#3b0a6e", "#3b0a6e", "#5a0fa6"], espuma: ["#8af0a0", "#8af0a0", "#a5cf3a", "#ffe01b"], toboga: "#7a2fb0", tubos: ["#7a2fb0", "#ffee00"], saia: ["#5a0fa6", "#a5cf3a"], roda: "#a5cf3a", painel: "#7b39c4", painel2: "#ffd800", janela: "#b4e04a", castelo: 1, bolas: ["#7be01b", "#2aa9e8"], degrau: "#a5cf3a", escorregador: "#1673e6", arco: "#5a0fa6" } },
  mar: { nome: "Fundo do mar", mural: "mar", volta: true, cor: "#0ea5e9", paredes: ["#12b5c4", "#12b5c4", "#12b5c4", "#12b5c4"], piso: { cor: "#1b6fb5", cor2: "#cdb98f" },
    casa: { parque: ["#1b7fd0", "#ff2fa3", "#e9e21b", "#f0862a", "#1f3f63", 0], coluna: "#f4f7fb", travessa: "#f4f7fb", pisos: ["#1d8fe0", "#e9e21b", "#f0862a"], espuma: ["#e9e21b", "#6f7fe8", "#ff2fa3", "#f0862a"], toboga: "#f4f7fb", saia: ["#ff2fd0", "#f97316"], roda: "#e9e21b" } },
  selva: { nome: "Selva", mural: "selva", volta: true, cor: "#22c55e", estilo: "selva", paredes: ["#c9dc9a", "#c9dc9a", "#c9dc9a", "#c9dc9a"], piso: { cor: "#cfc8ba", cor2: "#2f5a34" },
    casa: { parque: ["#1e90ff", "#ff7a1a", "#facc15", "#22a045", "#3b3d38", 0], coluna: "#1e90ff", travessa: "#ffa500", pisos: ["#0f7a2f", "#facc15", "#0f7a2f"], espuma: ["#ff7a1a", "#facc15", "#1e90ff", "#22a045"], toboga: "#ff7a1a", saia: ["#7a1f27", "#7a1f27"], roda: "#ffa500" } },
  praia: { nome: "Praia", mural: "praia", volta: true, ceu: "nuvens", cor: "#00b0c9", paredes: ["#5fc6d0", "#5fc6d0", "#5fc6d0", "#5fc6d0"], piso: { cor: "#12a3b0", cor2: "#e5d3b0" },
    casa: { parque: ["#1e8fff", "#f59e0b", "#fde047", "#8ee000", "#2f5c66", 0], coluna: "#8ee000", travessa: "#1e8fff", pisos: ["#1e8fff", "#f59e0b", "#1e8fff"], espuma: ["#fde047", "#f59e0b", "#1e8fff", "#8ee000"], toboga: "#1e9be8", saia: ["#f59e0b", "#1e8fff"], roda: "#f59e0b" } },
  espaco: { nome: "Espaço", mural: "espaco", volta: true, cor: "#7c3aed", escuro: true, teto: "#15132c", ceu: "estrelas", led: "#a78bfa", paredes: ["#1c1650", "#1c1650", "#1c1650", "#1c1650"], piso: { cor: "#2b2f55", cor2: "#5b4bd6", desenho: "circulos" },
    casa: { parque: ["#22d3ee", "#f472b6", "#facc15", "#a78bfa", "#1b1d3a", 0.34], coluna: "#e5e7ff", travessa: "#8b5cf6", pisos: ["#22d3ee", "#8b5cf6", "#f472b6"], espuma: ["#22d3ee", "#f472b6", "#facc15", "#a78bfa"], toboga: "#22d3ee", saia: ["#4c1d95", "#1e3a8a"], roda: "#f472b6" } },
  neon: { nome: "Neon arcade", mural: "neon", volta: true, cor: "#d946ef", estilo: "neon", escuro: true, teto: "#15132c", led: "#e879f9", paredes: ["#14122b", "#14122b", "#14122b", "#14122b"], piso: { cor: "#1a1c33", cor2: "#2d1f5c", desenho: "curvas" },
    casa: { parque: ["#22d3ee", "#ec2fd0", "#b6f135", "#ffb020", "#171930", 0.4], coluna: "#3b4260", travessa: "#22d3ee", pisos: ["#d946ef", "#22d3ee", "#a3e635"], espuma: ["#d946ef", "#22d3ee", "#a3e635", "#facc15"], toboga: "#d946ef", saia: ["#312e81", "#1f2937"], roda: "#22d3ee" } },
  doces: { nome: "Mundo dos doces", mural: "doces", volta: true, ceu: "nuvens", led: "#ffd3e2", cor: "#ec4899", paredes: ["#ffd3e6", "#ffd3e6", "#ffd3e6", "#ffd3e6"], piso: { cor: "#f9c4dc", cor2: "#bfeee4", desenho: "bolas" },
    casa: { parque: ["#7fdcd0", "#ff8cc0", "#ffd166", "#b79cf0", "#8a6f86", 0], coluna: "#ffffff", travessa: "#ff8cc0", pisos: ["#7fdcd0", "#ffd166", "#ff8cc0"], espuma: ["#ff8cc0", "#7fdcd0", "#ffd166", "#b79cf0"], toboga: "#ff6fae", saia: ["#ff8cc0", "#7fdcd0"], roda: "#ffd166" } },
  cidade: { nome: "Cidade", mural: "cidade", volta: true, ceu: "nuvens", cor: "#f97316", paredes: ["#bfe0f5", "#bfe0f5", "#bfe0f5", "#bfe0f5"], piso: { cor: "#8f979f", cor2: "#74b06a", desenho: "caminho" },
    casa: { parque: ["#2563eb", "#ef4444", "#facc15", "#f97316", "#33383f", 0], coluna: "#ef4444", travessa: "#facc15", pisos: ["#2563eb", "#facc15", "#ef4444"], espuma: ["#ef4444", "#facc15", "#2563eb", "#22c55e"], toboga: "#ef4444", saia: ["#2563eb", "#ef4444"], roda: "#facc15" } },
  natural: { nome: "Natural", mural: "colinas", volta: true, cor: "#8aa68a", paredes: ["#e4e8db", "#e4e8db", "#e4e8db", "#e4e8db"], piso: { cor: "#dcc7a5", cor2: "#b9c9ac" },
    casa: { parque: ["#8fb0c0", "#d98f73", "#e8c78f", "#9db39a", "#5b574e", 0], coluna: "#f1ece2", travessa: "#c79b6d", pisos: ["#9db39a", "#e3b98a", "#d98f73"], espuma: ["#d98f73", "#e8c78f", "#9db39a", "#8fb0c0"], toboga: "#9db39a", saia: ["#c9b18f", "#9db39a"], roda: "#e3b98a" } },
  /* Os do repertório (repertorio.py): as paletas dos espaços que o dono juntou. `mar`: as bolinhas; `forma`: as cascas.
     O ambiente: `volta` (o mural corre as quatro paredes), `escuro`, `teto`, `ceu` (teto.js), `led` (a cor da fita), `rodape` (fita no chão) e `piso.desenho` (piso.js). */
  minicidade: { nome: "Mini cidade à noite", mural: "noite", volta: true, cor: "#c2272d", escuro: true, teto: "#14142e", ceu: "estrelas", led: "#ffb27a", rodape: true, paredes: ["#2b2a5e", "#2b2a5e", "#2b2a5e", "#2b2a5e"], piso: { cor: "#8a86b8", cor2: "#a39fd0", desenho: "caminho" },
    casa: { parque: ["#9b86d4", "#f0682a", "#f3e3d3", "#2f9f86", "#24244a", 0.16], coluna: "#1b1e26", travessa: "#1b1e26", pisos: ["#c2272d", "#f0682a", "#9b86d4"], espuma: ["#f0682a", "#9b86d4", "#f3e3d3", "#2f6f63"], toboga: "#f3e3d3", saia: ["#17181d", "#f3e3d3"], roda: "#f0682a", mar: ["#ffffff", "#f4c7a8", "#8d93a5", "#3a3f4d", "#e9e4df"], forma: ["#c2272d", "#9b86d4", "#f0682a", "#2f6f63", "#f3c04b"], claro: "#f6efe4", escuro: "#1b1e26" } },
  galaxia: { nome: "Galáxia futurista", mural: "circuito", volta: true, cor: "#6d3fd6", escuro: true, teto: "#14132b", ceu: "estrelas", led: "#5ff0f2", rodape: true, paredes: ["#3a3d5c", "#3a3d5c", "#3a3d5c", "#3a3d5c"], piso: { cor: "#7c82a0", cor2: "#6b6fa0", desenho: "circulos" },
    casa: { parque: ["#19c2c9", "#e13aa6", "#f6c12d", "#8a5cf0", "#20223f", 0.3], coluna: "#d9dde6", travessa: "#19c2c9", pisos: ["#6d3fd6", "#e13aa6", "#19c2c9"], espuma: ["#e13aa6", "#6d3fd6", "#19c2c9", "#f6c12d"], toboga: "#e13aa6", saia: ["#2a2350", "#19c2c9"], roda: "#19c2c9", mar: ["#ffffff", "#7a4fe0", "#19c2c9", "#e13aa6", "#c9cdd8"], forma: ["#6d3fd6", "#e13aa6", "#19c2c9", "#3f4a7a", "#f6c12d"], claro: "#eef0f6", escuro: "#232738" } },
  macaron: { nome: "Macaron", mural: "arcos", volta: true, cor: "#b99be6", ceu: "nuvens", led: "#ffd3e2", paredes: ["#f3e7fb", "#f3e7fb", "#f3e7fb", "#f3e7fb"], piso: { cor: "#fbeee6", cor2: "#f8d3c4", desenho: "xadrez" },
    casa: { parque: ["#8fd9d0", "#f5a9c4", "#ffd45e", "#b99be6", "#8d7f98", 0], coluna: "#ffffff", travessa: "#b99be6", pisos: ["#b99be6", "#f5a9c4", "#8fd9d0"], espuma: ["#f5a9c4", "#b99be6", "#ffd45e", "#8fd9d0"], toboga: "#f5a9c4", saia: ["#b99be6", "#f5a9c4"], roda: "#ffd45e", mar: ["#ffffff", "#f7bcd2", "#c3aef0", "#a9e2dc", "#fbe3ea"], forma: ["#b99be6", "#f5a9c4", "#8fd9d0", "#7a5bc4", "#ffd45e"], claro: "#fff8f3", escuro: "#4a3a78" } },
  turbo: { nome: "Turbo azul e laranja", mural: "faixas", volta: true, cor: "#1f5fbf", teto: "#1d2740", led: "#bfe4ff", paredes: ["#7fc0ec", "#7fc0ec", "#7fc0ec", "#7fc0ec"], piso: { cor: "#c3ccd6", cor2: "#ff9a45", desenho: "curvas" },
    casa: { parque: ["#1f5fbf", "#ff7a1f", "#ffc629", "#7cc7ea", "#26303f", 0], coluna: "#20242c", travessa: "#20242c", pisos: ["#1f5fbf", "#ff7a1f", "#ffc629"], espuma: ["#ff7a1f", "#1f5fbf", "#ffc629", "#7cc7ea"], toboga: "#ffc629", saia: ["#1f5fbf", "#ff7a1f"], roda: "#ffc629", mar: ["#ffffff", "#1f5fbf", "#7cc7ea", "#ffc629", "#ff7a1f"], forma: ["#1f5fbf", "#ff7a1f", "#ffc629", "#e8432e", "#7cc7ea"], claro: "#fdf6e6", escuro: "#1b2230" } },
  menta: { nome: "Menta e areia", mural: "menta", volta: true, cor: "#3f9b74", ceu: "nuvens", led: "#fff0c9", paredes: ["#abe5cd", "#abe5cd", "#abe5cd", "#abe5cd"], piso: { cor: "#efe9da", cor2: "#b5dfca", desenho: "bolas" },
    casa: { parque: ["#3f9b74", "#e58a3a", "#e9c98f", "#8fcfb0", "#47564d", 0], coluna: "#ffffff", travessa: "#3f9b74", pisos: ["#3f9b74", "#e9c98f", "#8fcfb0"], espuma: ["#8fcfb0", "#e9c98f", "#e58a3a", "#3f9b74"], toboga: "#2f7a5b", saia: ["#3f9b74", "#f3ead6"], roda: "#e58a3a", mar: ["#ffffff", "#8fcfb0", "#f0b445", "#e6efe8", "#bfe0cf"], forma: ["#3f9b74", "#e9c98f", "#8fcfb0", "#e58a3a", "#2f7a5b"], claro: "#fbf5e6", escuro: "#23493a" } },
  vulcao: { nome: "Ilha do vulcão", mural: "vulcao", volta: true, cor: "#f0641a", ceu: "nuvens", led: "#ffdca0", paredes: ["#7fd0ea", "#7fd0ea", "#7fd0ea", "#7fd0ea"], piso: { cor: "#f0d9a6", cor2: "#4fb8dc", desenho: "curvas" },
    casa: { parque: ["#1aa6b8", "#f0641a", "#ffc51f", "#e8388a", "#3d3a3a", 0], coluna: "#7a4a26", travessa: "#7a4a26", pisos: ["#f0641a", "#1f9d5b", "#ffc51f"], espuma: ["#f0641a", "#1aa6b8", "#ffc51f", "#e8388a"], toboga: "#ffc51f", saia: ["#7a4a26", "#1f9d5b"], roda: "#ffc51f", mar: ["#1f8fe0", "#5cc0f0", "#ffffff", "#0f6fc0", "#a9def5"], forma: ["#f0641a", "#1aa6b8", "#ffc51f", "#e8388a", "#1f9d5b"], claro: "#fff4dc", escuro: "#4a2c16" } },
  pop: { nome: "Pop art", mural: "pop", volta: true, cor: "#7c3fc4", teto: "#35236b", led: "#fff3c4", paredes: ["#f7f2ea", "#f7f2ea", "#f7f2ea", "#f7f2ea"], piso: { cor: "#f4f1ec", cor2: "#e4dcf2", desenho: "bolas" },
    casa: { parque: ["#3cc6c9", "#ff7a3c", "#7fd13b", "#f28fb8", "#3a3352", 0], coluna: "#f4f1ec", travessa: "#7c3fc4", pisos: ["#7c3fc4", "#ff7a3c", "#7fd13b"], espuma: ["#ff7a3c", "#7fd13b", "#3cc6c9", "#f28fb8"], toboga: "#7fd13b", saia: ["#17181d", "#ffffff"], roda: "#f7d23e", mar: ["#ffffff", "#9fdcd8", "#7c3fc4", "#1f5a4a", "#f1edf6"], forma: ["#7c3fc4", "#ff7a3c", "#f28fb8", "#3cc6c9", "#7fd13b"], claro: "#fff7ee", escuro: "#17181d" } },
  faisca: { nome: "Faísca preto e amarelo", mural: "faiscas", volta: true, cor: "#ffc51f", teto: "#23232c", led: "#ffd75a", rodape: true, paredes: ["#5a5968", "#5a5968", "#5a5968", "#5a5968"], piso: { cor: "#a5a6b0", cor2: "#ffc51f", desenho: "hexagonos" },
    casa: { parque: ["#6b3fc0", "#ff6a21", "#ffc51f", "#f4f1ea", "#1b1d22", 0.1], coluna: "#17191e", travessa: "#17191e", pisos: ["#ffc51f", "#ff6a21", "#6b3fc0"], espuma: ["#ff6a21", "#ffc51f", "#6b3fc0", "#f4f1ea"], toboga: "#ffc51f", tubos: ["#ffffff", "#ffc51f"], saia: ["#17191e", "#ff6a21"], roda: "#ff6a21", mar: ["#4a4c55", "#ff6a21", "#ffc51f", "#2b2d34", "#f4f1ea"], forma: ["#ff6a21", "#ffc51f", "#6b3fc0", "#3a3d47", "#19b6b0"], claro: "#f6f1e6", escuro: "#17191e" } },
  /* a luz negra: a sala preta em que a espuma acende (o parque de trampolins moderno) */
  luznegra: { nome: "Luz negra", mural: "zigue", volta: true, cor: "#ff2e8a", estilo: "neon", escuro: true, teto: "#0f0d17", led: "#7a5cff", rodape: true, paredes: ["#1a1624", "#1a1624", "#1a1624", "#1a1624"], piso: { cor: "#17161f", cor2: "#2a2140", desenho: "liso" },
    casa: { parque: ["#1f63ff", "#ff2e8a", "#c6f22e", "#ff5a1f", "#15151d", 0.42], coluna: "#22222e", travessa: "#22222e", pisos: ["#1f63ff", "#ff2e8a", "#c6f22e"], espuma: ["#1f63ff", "#ff2e8a", "#c6f22e", "#ff5a1f"], toboga: "#ff2e8a", tubos: ["#c6f22e", "#1f63ff"], saia: ["#15151d", "#ff2e8a"], roda: "#c6f22e", mar: ["#1f63ff", "#ff2e8a", "#c6f22e", "#7a35e8", "#ff5a1f"], forma: ["#ff2e8a", "#1f63ff", "#c6f22e", "#ff5a1f", "#7a35e8"], claro: "#f2f0ff", escuro: "#15151d" } },
  laboratorio: { nome: "Laboratório branco", mural: "circuito", volta: true, cor: "#f28c1e", led: "#ffffff", rodape: true, paredes: ["#eef1f5", "#eef1f5", "#eef1f5", "#eef1f5"], piso: { cor: "#dfe3e8", cor2: "#f9c078", desenho: "terrazzo" },
    casa: { parque: ["#19a8c9", "#f28c1e", "#ffd42e", "#7a8794", "#2b303a", 0], coluna: "#eef0f3", travessa: "#2b303a", pisos: ["#f28c1e", "#eef0f3", "#ffd42e"], espuma: ["#f28c1e", "#ffd42e", "#2b303a", "#19a8c9"], toboga: "#ffd42e", saia: ["#eef0f3", "#2b303a"], roda: "#ffd42e", mar: ["#ffe14a", "#ffffff", "#9aa1ab", "#4f5661", "#f6c12d"], forma: ["#f28c1e", "#f2f3f5", "#ffd42e", "#19a8c9", "#4f5661"], claro: "#ffffff", escuro: "#232833" } },
};
export const MURAIS = { "": "Lisa", mar: "Fundo do mar", ondas: "Ondas e peixes", selva: "Selva", vulcao: "Ilha do vulcão", espaco: "Espaço", orbitas: "Planetas e órbitas", circuito: "Painéis de nave", neon: "Neon", zigue: "Zigue-zague de luz negra", raios: "Raios e saltadores", doces: "Doces", arcos: "Arcos e portas", cidade: "Cidade", noite: "Cidade à noite", colinas: "Colinas", menta: "Colinas e nuvens", baloes: "Balões e nuvens", pop: "Pop art", faixas: "Faixas de velocidade", faiscas: "Raios e círculos", praia: "Praia de férias", farol: "Farol e barquinhos", recife: "Recife de corais", montanhas: "Montanhas e pinheiros", bosque: "Bosque encantado", folhas: "Folhagem tropical", cachoeira: "Cachoeira na mata", dinos: "Vale dos dinossauros", pipas: "Pipas e cata-ventos", castelo: "Castelo nas nuvens", confeitaria: "Serra de sorvete", vila: "Rua das lojinhas", rua: "Rua iluminada", parque: "Parque de diversões", circo: "Lona do circo", base: "Base espacial", tunel: "Túnel de luz", retro: "Estrada retrô", estadio: "Estádio lotado", grafite: "Muro de grafite", fabrica: "Fábrica de bolinhas", quadrinhos: "Quadrinhos", tinta: "Ateliê de tinta", bolhas: "Chuva de bolinhas", volumes: "Formas em relevo", supergrafico: "Faixas gigantes", cubos: "Cubos em 3D" };
/** O tema pede a luz baixa (a fita, as telas e o céu aparecem mais)? */
export const temaEscuro = (tema) => !!(TEMAS[tema] || {}).escuro;

/** As cores do sob medida: as do tema ou, com uma cor raiz escolhida à mão, uma paleta feita dela. */
export function coresDaCasa(tema, cor, paletaDaCor) {
  const t = TEMAS[tema];
  if (t && (!cor || cor === t.cor || !paletaDaCor)) return t.casa;
  if (!paletaDaCor) return TEMAS.selva.casa;
  const p = paletaDaCor(cor || "#2563eb", (t || {}).estilo || "colorido");
  return { coluna: p.estrutura, travessa: p.acento, pisos: [p.piso, p.destaque, p.varias[0]], espuma: [p.varias[0], p.acento, p.destaque, p.varias[3]], toboga: p.destaque, saia: [p.estrutura, p.varias[3]], roda: p.acento };
}

const claridade = (c) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255); return 0.299 * r + 0.587 * g + 0.114 * b; };
/** As cores do tema nos papéis do projetista (montar3d-gerador.js): a área baby e a ilha kids combinam com o resto da sala. */
export function paletaDoTema(tema) {
  const t = TEMAS[tema], c = t && t.casa; if (!c) return null;
  const forma = c.forma || [...c.pisos, ...c.espuma], n = (l, i) => l[i % l.length], firme = [t.cor, ...forma].find((v) => claridade(v) < 0.72) || t.cor;
  return { estrutura: firme, piso: n(c.pisos, 0), destaque: c.toboga, acento: c.roda, apoio: c.escuro || "#2b2f3a", protecao: n(c.espuma, 3), clara: c.claro || "#ffffff", chao: n(c.pisos, 1), chao2: n(c.espuma, 2), varias: [n(c.espuma, 0), c.roda, c.toboga, n(c.pisos, 1), n(c.pisos, 0), n(c.espuma, 2)] };
}
/** A cor que um móvel da loja ganha do tema enquanto ninguém escolhe outra. O balcão leva letra branca: a dele é sempre firme. */
export function corDoMovel(apoio, tema) {
  const t = TEMAS[tema], c = t && t.casa; if (!c) return "";
  const firmes = [t.cor, ...(c.forma || []), ...c.pisos, ...c.espuma].filter((v) => claridade(v) < 0.6), n = (i) => firmes[i % Math.max(1, firmes.length)] || t.cor;
  return { recepcao: n(0), letreiro: n(0), totem: n(1), banco: c.toboga, sofa: n(2), mesinha: c.roda, vaso: n(1) }[apoio] || "";
}

/* ---------------------------------------------------------------- o brinquedão em linha */
const NOMES_DO_MEIO = { sacos: "Sacos de empurrar", rolos: "Rolos", tunel: "Túnel de rede", janela: "Mirante", rampa: "Rampa de rolos", roda: "Roda", ondas: "Ondas de rede" };

/** As brincadeiras do meio para `vagas` módulos: as largas primeiro, sem repetir enquanto der. */
function escolherMeio(vagas, N, sem, rnd) {
  const duplas = ["roda", "ondas"].filter((k) => !sem.has(k)).sort(() => rnd() - 0.5);
  if (N >= 2 && !sem.has("rampa")) duplas.unshift("rampa");
  const simples = ["sacos", "rolos", "tunel", "janela"].filter((k) => !sem.has(k)).sort(() => rnd() - 0.5);
  if (!simples.length) simples.push("janela");
  const saida = [];
  let falta = vagas;
  if (falta % 2 || !duplas.length || falta >= 6) { saida.push(simples.shift()); falta--; }
  while (falta >= 2 && duplas.length) { saida.push(duplas.shift()); falta -= 2; }
  const reserva = ["sacos", "janela", "rolos", "tunel"].filter((k) => !sem.has(k));
  for (let i = 0; falta > 0; i++, falta--) saida.push(simples.shift() || reserva[i % Math.max(1, reserva.length)] || "janela");
  // no andar de cima: os simples; depois a rampa desce; a roda e as ondas ficam na ponta
  const ordem = { sacos: 0, rolos: 0, tunel: 0, janela: 0, rampa: 1, ondas: 2, roda: 3 };
  return saida.sort((a, b) => ordem[a] - ordem[b]);
}

/**
 * O brinquedão em linha (costas na parede, -z): { pecas, modulos, regras, niveis, perfil }.
 * `op`: { cores, sem: [brincadeiras tiradas], escorregador }.
 */
export function linha(W, D, H, semente, op = {}) {
  const rnd = sorteio(semente);
  const C = op.cores || TEMAS.selva.casa;
  const sem = new Set(op.sem || []);
  const pc = PADRAO.coluna, pt = PADRAO.travessa;
  const N = H >= PADRAO.andares[2] + PADRAO.guarda + 0.1 ? 2 : 1;
  const nivel = PADRAO.andares;
  const n = Math.max(5, Math.round((W - pc) / PADRAO.modulo));
  const m = (W - pc) / n;
  const fileira = Math.min(PADRAO.fileira, D - pc);
  const z0 = -D / 2 + pc / 2, z1 = z0 + fileira;
  const zf = Math.max(z1, D / 2 - PADRAO.degrau - pc / 2);
  const fundo = zf - z1 > 0.5; // as baias da piscina e da cama vão até a frente
  const espelho = rnd() < 0.5 ? -1 : 1;
  const X = (k) => a3(espelho * (-W / 2 + pc / 2 + k * m)); // k em módulos, a partir da piscina
  const pecas = [], modulos = [], regras = [];
  const por = (tipo, p, d, r, cor, extra) => pecas.push({ tipo, p: p.map(a3), r: ((r || 0) % 360 + 360) % 360, d, cor, ...(extra || {}) });

  const comCama = n >= 7 && !sem.has("cama");
  const vagas = n - 4 - (comCama ? 2 : 0);
  const meio = escolherMeio(vagas, N, sem, rnd);
  // o que vai em cada módulo: { k0, k1, tipo, lv (andar de cima), baia }
  const lista = [{ tipo: "piscina", k0: 0, k1: 2, lv: 0, baia: true, nome: "Piscina de bolinhas" }, { tipo: "torre", k0: 2, k1: 3, lv: N, nome: "Torre do tobogã" }, { tipo: "subida", k0: 3, k1: 4, lv: N, nome: "Subida" }];
  let k = 4, lv = N;
  for (const tipo of meio) {
    const larg = tipo === "rampa" || tipo === "roda" || tipo === "ondas" ? 2 : 1;
    lista.push({ tipo, k0: k, k1: k + larg, lv, nome: NOMES_DO_MEIO[tipo] });
    k += larg;
    if (tipo === "rampa") lv = N - 1;
    else if (tipo === "ondas") lv = Math.max(1, lv);
  }
  if (comCama) lista.push({ tipo: "cama", k0: k, k1: k + 2, lv: 0, baia: true, nome: "Cama elástica" });

  const topoDe = (u) => (u.lv ? nivel[u.lv] : nivel[1]) + PADRAO.guarda;
  const TOPO = Math.max(...lista.map(topoDe));

  // as colunas: em cada nó da fileira de trás e da frente; nas baias, também na frente de tudo
  const nos = new Map();
  const no = (kk, z, alt) => { const c = kk.toFixed(1) + "|" + z.toFixed(3); nos.set(c, { kk, z, alt: Math.max(alt, (nos.get(c) || {}).alt || 0) }); };
  for (const u of lista) {
    const alt = topoDe(u);
    const dentro = u.tipo === "rampa" || u.tipo === "roda" || u.tipo === "ondas" ? [u.k0, u.k1] : u.k1 - u.k0 > 1 ? [u.k0, u.k0 + 1, u.k1] : [u.k0, u.k1];
    const zs = u.baia && fundo ? [z0, zf] : [z0, z1];
    for (const kk of dentro) for (const z of zs) {
      if (u.baia && kk === u.k0 + 1 && z === zf) continue; // o vão da frente da baia fica livre
      no(kk, z, alt);
    }
    if (u.baia && fundo) { for (const kk of [u.k0, u.k1]) no(kk, z1, alt); }
  }
  // o apoio do meio dos vãos de 2 módulos que levam piso (com um vão só, a travessa de 2,15 m não
  // passa na conta de flexão: arquiteto/execucao.js, memorial)
  for (const u of lista) {
    if (!["rampa", "roda", "ondas"].includes(u.tipo)) continue;
    const alto = u.tipo === "rampa" ? (nivel[u.lv] + nivel[u.lv - 1]) / 2 : u.tipo === "roda" ? nivel[u.lv - 1] : nivel[0];
    for (const z of [z0, z1]) no(u.k0 + 1, z, a3(alto + (alto > nivel[0] ? 0 : pt / 2)));
  }
  for (const { kk, z, alt } of nos.values()) por("coluna", [X(kk), 0, z], { altura: a3(alt), diametro: pc }, 0, C.coluna);

  // as travessas, de eixo a eixo
  const feitas = new Set();
  const barraX = (ka, kb, y, z) => {
    const c = `x${ka}|${kb}|${y}|${z.toFixed(3)}`;
    if (feitas.has(c)) return; feitas.add(c);
    por("barra", [(X(ka) + X(kb)) / 2, y, z], { comprimento: a3((kb - ka) * m), diametro: pt }, 0, C.travessa);
  };
  const barraZ = (kk, y, za, zb) => {
    const c = `z${kk}|${y}|${za.toFixed(3)}|${zb.toFixed(3)}`;
    if (feitas.has(c)) return; feitas.add(c);
    por("barra", [X(kk), y, (za + zb) / 2], { comprimento: a3(zb - za), diametro: pt }, 90, C.travessa);
  };
  const quadro = (u, y, za = z0, zb = z1) => {
    const inteiro = ["rampa", "roda", "ondas"].includes(u.tipo) && y > (u.tipo === "roda" ? nivel[u.lv - 1] : nivel[0]) + 0.01;
    const partes = u.k1 - u.k0 > 1 && !inteiro ? [[u.k0, u.k0 + 1], [u.k0 + 1, u.k1]] : [[u.k0, u.k1]];
    for (const [ka, kb] of partes) { barraX(ka, kb, y, za); if (!(u.baia && zb === zf)) barraX(ka, kb, y, zb); }
    if (u.baia && zb === zf) barraX(u.k0, u.k1, y, zb);
    for (const kk of [u.k0, u.k1]) {
      if (u.baia && fundo) { barraZ(kk, y, z0, z1); barraZ(kk, y, z1, zf); } else barraZ(kk, y, za, zb);
    }
  };
  const vao = (kk) => (X(kk[0]) + X(kk[1])) / 2;
  const LV = a3(m - pc), FV = a3(fileira - pc), zm = (z0 + z1) / 2;
  const piso = (u, y, cor, cor2) => por("plataforma", [vao([u.k0, u.k1]), y + 0.04, zm], { largura: a3((u.k1 - u.k0) * m - 0.02), profundidade: a3(fileira - 0.02), espessura: 0.05 }, 0, cor, cor2 ? { cor2 } : null);
  const redeX = (u, y, z, alt) => por("rede", [vao([u.k0, u.k1]), y + pt, z], { largura: a3((u.k1 - u.k0) * m - pc), altura: a3(alt || PADRAO.guarda - 2 * pt + 0.09) }, 0, "#1f2937", { cor2: C.travessa });
  const redeZ = (kk, y, alt) => por("rede", [X(kk), y + pt, zm], { largura: FV, altura: a3(alt || PADRAO.guarda - 2 * pt + 0.09) }, 90, "#1f2937", { cor2: C.travessa });

  let corSeq = 0;
  const espuma = () => C.espuma[corSeq++ % C.espuma.length];
  for (const u of lista) {
    const topo = topoDe(u), xc = vao([u.k0, u.k1]), larg = (u.k1 - u.k0) * m;
    const zb = u.baia && fundo ? zf : z1, zc = (z0 + zb) / 2, prof = zb - z0;
    quadro(u, nivel[0], z0, zb);
    quadro(u, a3(topo - pt), z0, zb);
    if (u.tipo === "piscina") {
      por("piscina", [xc, 0, zc], { largura: a3(larg - 0.04), profundidade: a3(prof - 0.04), altura: 0.45 }, 0, C.saia[0]);
      por("degraus_espuma", [X(u.k0 + 0.55), 0, a3(zb + pc / 2 + 0.2)], { largura: 0.7, altura: 0.4, degraus: 1 }, 90, C.espuma[0]);
      redeX(u, a3(nivel[0] + 0.33), z0, a3(topo - nivel[0] - 0.5));
      // o tobogã: sai do andar mais alto da torre ao lado e desce em curva dentro da piscina
      if (fundo && !sem.has("toboga")) {
        const R = Math.max(0.6, Math.min(0.68, prof / 2 - 0.4)), alto = nivel[N] + 0.08;
        const px = a3(X(u.k1) - espelho * (R + 0.41));
        por("toboga", [px, 0.06, a3(zm + R)], { altura: a3(alto), raio: a3(R), voltas: N === 2 ? 1 : 0.5, fechado: 1, espelhado: espelho > 0 ? 0 : 1 }, espelho > 0 ? 180 : 0, C.toboga);
        regras.push(`Tobogã de tubo fechado: sai a ${cm(alto)} m e desce dentro da piscina de bolinhas.`);
      }
    } else if (u.tipo === "cama") {
      por("cama", [xc, 0, zc], { largura: a3(larg - 0.04), profundidade: a3(prof - 0.04), altura: 0.6 }, 0, C.pisos[1]);
      const faixas = [[larg - pc, xc, zb, 0], [prof - pc, X(u.k1), zc, 90]];
      for (const [l, x, z, r] of faixas) por("painel", [x, 0.02, z], { largura: a3(l), altura: 0.48, espessura: 0.03 }, r, C.saia[1]);
      por("degraus_espuma", [xc, 0, a3(zb + pc / 2 + 0.2)], { largura: 0.8, altura: 0.5, degraus: 1 }, 90, C.espuma[1]);
      redeX(u, 0.55, z0, a3(topo - 0.7));
      por("rede", [X(u.k1), 0.62, zc], { largura: a3(prof - pc), altura: a3(topo - 0.8) }, 90, "#1f2937", { cor2: C.travessa });
      por("rede", [X(u.k0), 0.62, zc], { largura: a3(prof - pc), altura: a3(topo - 0.8) }, 90, "#1f2937", { cor2: C.travessa });
    } else if (u.tipo === "rampa") {
      // a base e, por cima, a descida de um andar para o outro com os rolos atravessados
      piso(u, nivel[0], C.pisos[1]);
      por("triangulo", [X(u.k0 + 0.6), nivel[0] + 0.09, zm], { largura: 0.5, altura: 0.32, profundidade: FV }, 0, espuma());
      por("triangulo", [X(u.k0 + 1.4), nivel[0] + 0.09, zm], { largura: 0.5, altura: 0.32, profundidade: FV }, 0, espuma());
      por("rampa_rolos", [xc, nivel[u.lv - 1], zm], { comprimento: a3(larg), altura: a3(nivel[u.lv] - nivel[u.lv - 1]), largura: a3(fileira), rolos: 4 }, espelho > 0 ? 0 : 180, C.travessa, { cor2: C.pisos[0] });
      redeX(u, nivel[u.lv - 1], z0, a3(topo - nivel[u.lv - 1] - 2 * pt));
      redeX(u, nivel[u.lv - 1], z1, a3(topo - nivel[u.lv - 1] - 2 * pt));
      regras.push("Rampa de rolos de espuma ligando os dois andares.");
    } else if (u.tipo === "roda") {
      const baixo = u.lv - 1, R = Math.min(larg / 2 - 0.12, (topo - nivel[baixo]) / 2 - 0.05);
      piso(u, nivel[0], C.pisos[1]);
      if (baixo > 0) { quadro(u, nivel[baixo]); redeX(u, nivel[0], z0, a3(nivel[1] - nivel[0] - pt)); }
      por("roda", [xc, a3(nivel[baixo] + pt - 0.02), zm], { diametro: a3(R * 2), profundidade: a3(fileira) }, 0, C.coluna, { cor2: C.roda });
      por("sacos", [xc, a3(nivel[baixo] + 0.4), zm], { largura: 0.4, altura: a3(topo - nivel[baixo] - 0.5), quantidade: 1 }, 0, espuma());
      redeX(u, nivel[baixo], z0, a3(topo - nivel[baixo] - 2 * pt));
      regras.push(`Roda de ${cm(R * 2)} m com o piso de ripas em curva.`);
    } else if (u.tipo === "ondas") {
      piso(u, nivel[0], C.pisos[1]);
      por("ondas", [xc, a3(nivel[0] + 0.2), zm], { largura: a3(larg - pc), altura: a3(topo - nivel[0] - 0.3), profundidade: a3(FV), quantidade: u.lv > 1 ? 5 : 3 }, 0, C.espuma[0], { cor2: C.espuma[1] });
      redeX(u, nivel[0], z0, a3(topo - nivel[0] - 2 * pt));
      redeX(u, nivel[0], z1, a3(topo - nivel[0] - 2 * pt));
      regras.push("Ondas de rede empilhadas: sobe-se rastejando de uma para a outra.");
    } else {
      piso(u, nivel[0], C.pisos[1]);
      for (let a = 1; a <= u.lv; a++) {
        quadro(u, nivel[a]);
        if (u.tipo === "subida") {
          // de andar em andar por meio piso, um para cada lado (sobe-se no vão)
          por("meio_piso", [xc, a3((nivel[a - 1] + nivel[a]) / 2 + 0.04), zm], { largura: LV, profundidade: FV, espessura: 0.05 }, a % 2 ? 0 : 180, C.pisos[1]);
          por("meio_piso", [xc, a3(nivel[a] + 0.04), zm], { largura: a3(m - 0.02), profundidade: a3(fileira - 0.02), espessura: 0.05 }, a % 2 ? 180 : 0, C.pisos[a % C.pisos.length]);
        } else piso(u, nivel[a], C.pisos[(a + u.k0) % C.pisos.length], (a + u.k0) % 2 ? C.pisos[(a + u.k0 + 1) % C.pisos.length] : null);
        redeX(u, nivel[a], z0);
        const escorrega = u.tipo === "torre" && a === 1 && zf - z1 >= 0.95 && !sem.has("escorregador");
        if (escorrega) {
          const comp = a3(D / 2 - 0.02 - z1);
          por("escorregador", [xc, 0, a3(z1 + comp / 2)], { comprimento: comp, altura: a3(nivel[1] + 0.06), largura: a3(Math.min(0.9, LV)), fechado: 0 }, 270, C.pisos[0] === C.travessa ? C.toboga : C.pisos[0]);
          regras.push(`Escorregador para a frente, saindo do andar de ${cm(nivel[1])} m.`);
        } else if (a === u.lv && u.tipo !== "torre" && u.tipo !== "tunel") por("janela_x", [xc, a3(nivel[a] + pt), z1], { largura: LV, altura: a3(PADRAO.guarda - pt - 0.12) }, 0, C.espuma[2], { cor2: C.espuma[0] });
        else redeX(u, nivel[a], z1);
      }
      const base = nivel[0] + 0.09, teto = a3(topo - pt);
      if (u.tipo === "sacos") por("sacos", [xc, a3(nivel[u.lv] + 0.25), zm], { largura: a3(LV * 0.8), altura: a3(teto - nivel[u.lv] - 0.25), quantidade: 2, profundidade: a3(FV * 0.7) }, 0, C.espuma[0]);
      if (u.tipo === "rolos") for (const [i, y] of [0.35, 0.72].entries()) por("rolo", [xc, a3(nivel[u.lv] + y), zm], { comprimento: FV, diametro: 0.2 }, 90, C.espuma[i]);
      if (u.tipo === "tunel") por("tunel_rede", [xc, a3(nivel[u.lv] + 0.1), zm], { comprimento: a3(m * 0.95), diametro: 0.72 }, 0, C.espuma[3]);
      if (u.tipo !== "torre" && u.tipo !== "subida") por("triangulo", [xc, base, zm], { largura: 0.55, altura: 0.34, profundidade: FV }, 0, espuma());
      if (u.tipo === "torre" && nivel[1]) por("pendulos", [xc, base, zm], { largura: a3(LV * 0.8), altura: 0.85, quantidade: 3 }, 0, espuma());
    }
    modulos.push({ nome: u.nome, tipo: u.tipo, x0: a3(Math.min(X(u.k0), X(u.k1))), x1: a3(Math.max(X(u.k0), X(u.k1))), z0: a3(z0), z1: a3(zb), lv: u.lv, topo: a3(topo) });
  }
  // os lados de fora de cada andar alto (onde não há vizinho no mesmo andar)
  for (const [i, u] of lista.entries()) {
    if (!u.lv) continue;
    for (const [viz, kk] of [[lista[i - 1], u.k0], [lista[i + 1], u.k1]]) {
      for (let a = 1; a <= u.lv; a++) {
        if (viz && viz.lv >= a) continue;
        if (viz && viz.tipo === "piscina" && a === N && u.tipo === "torre" && fundo && !sem.has("toboga")) continue; // a boca do tobogã
        redeZ(kk, nivel[a]);
      }
    }
  }
  regras.unshift(`${n} módulos de ${cm(m)} m de eixo a eixo, fileira de ${cm(fileira)} m de fundo, ${N} ${N > 1 ? "andares" : "andar"} (${nivel.slice(1, N + 1).map((v) => cm(v) + " m").join(" e ")}), topo a ${cm(TOPO)} m.`);
  regras.push("Rede de proteção em todo lado aberto dos andares altos.");
  return { pecas, modulos: modulos.sort((a, b) => a.x0 - b.x0), regras, niveis: nivel.slice(0, N + 1), topo: TOPO, perfil: pc, altura: TOPO, titulo: "Brinquedão em linha" };
}

/* ---------------------------------------------------------------- a torre da casa */
export const TORRE = { modulo: 1.065, fileira: 1.1, base: 0.353, passo: 0.963, travessa: 0.094, coluna: 0.122, degrau: 0.6 };

/**
 * O brinquedão em torre: a piscina embaixo com o tobogã de tubo dentro, o escorregador aberto, os
 * andares em cima e a subida em triângulos na ponta. `D` conta os degraus da frente.
 */
export function torre(W, D, H, semente, op = {}) {
  const rnd = sorteio(semente), C = op.cores || TEMAS.selva.casa, sem = new Set(op.sem || []);
  const pc = TORRE.coluna, pt = TORRE.travessa;
  const pecas = [], modulos = [], regras = [];
  const por = (tipo, p, d, r, cor, extra) => pecas.push({ tipo, p: p.map(a3), r: ((r || 0) % 360 + 360) % 360, d, cor, ...(extra || {}) });
  const n = Math.max(4, Math.round((W - pc) / TORRE.modulo)), m = (W - pc) / n;
  const nz = Math.max(2, Math.floor((D - TORRE.degrau - pc) / 1.02)), mz = Math.min(1.15, (D - TORRE.degrau - pc) / nz);
  const alto = (i) => a3(TORRE.base + i * TORRE.passo); // o eixo da travessa do andar i
  const F = Math.max(1, Math.min(3, Math.floor((H - 0.1 - TORRE.base) / TORRE.passo) - 1)); // andares de brincar acima da piscina
  const TOPO = F + 1, voo = F >= 2 ? 2 : 1; // o andar de onde sai o tobogã
  const espelho = rnd() < 0.5 ? -1 : 1;
  const X = (k) => a3(espelho * (-W / 2 + pc / 2 + k * m)), z0 = -D / 2 + pc / 2, Z = (k) => a3(z0 + k * mz);
  const meioX = (k) => (X(k) + X(k + 1)) / 2, meioZ = (k) => (Z(k) + Z(k + 1)) / 2;
  const p = n - 1 <= 6 ? n - 1 : Math.max(4, Math.round(n * 0.55)); // até onde vai a piscina
  const LV = a3(m - pc), PV = a3(mz - pc), sub = n - 1;

  // o que cada célula tem em cada andar: "piso", "vazio" (aberto para a piscina) ou "" (não existe)
  const cel = (i, k, a) => {
    if (i < 0 || i >= n || k < 0 || k >= nz) return "";
    if (i === sub) return k === 0 ? "subida" : "";
    if (a === 0) return i < p ? "piscina" : "piso";
    if (i >= p) return a <= F ? "piso" : "";
    if (a < voo) return "vazio";
    if (a === voo && voo < F) return i >= 2 && k === 0 ? "piso" : "vazio"; // embaixo do último andar, o tobogã
    if (a === F) return voo === F ? (i >= 2 && k === 0 ? "piso" : "vazio") : k === 0 || i < 2 || (k === 1 && rnd2(i, k) < 0.35) ? "piso" : "vazio";
    return "";
  };
  const semear = Math.floor(rnd() * 97) + 3, rnd2 = (i, k) => (((i * 31 + k * 17 + semear) * 7919) % 101) / 101;
  // até que andar a célula sobe (a coluna e o quadro de cima)
  const topoDa = (i, k) => { if (!cel(i, k, 0)) return -1; if (i === sub) return TOPO; for (let a = F; a >= 1; a--) if (cel(i, k, a) === "piso") return a + 1; return Math.max(voo, 1); };

  const nos = new Map(), barras = new Set();
  const coluna = (i, k, a) => { const c = i + "|" + k; nos.set(c, Math.max(a, nos.get(c) || 0)); };
  const barra = (i, k, eixo, y) => {
    const c = `${i}|${k}|${eixo}|${a3(y)}`;
    if (barras.has(c)) return; barras.add(c);
    if (eixo === "x") por("barra", [meioX(i), y - pt / 2, Z(k)], { comprimento: a3(m), diametro: pt }, 0, C.travessa);
    else por("barra", [X(i), y - pt / 2, meioZ(k)], { comprimento: a3(mz), diametro: pt }, 90, C.travessa);
  };
  const quadro = (i, k, y) => { barra(i, k, "x", y); barra(i, k + 1, "x", y); barra(i, k, "z", y); barra(i + 1, k, "z", y); };
  for (let i = 0; i < n; i++) for (let k = 0; k < nz; k++) {
    const t = topoDa(i, k);
    if (t < 0) continue;
    for (const [q, w] of [[i, k], [i + 1, k], [i, k + 1], [i + 1, k + 1]]) coluna(q, w, t);
    if (i < p && i !== sub) {
      // a piscina só leva travessa na beira; no meio dela, os pés ficam no fundo
      if (k === 0) barra(i, 0, "x", alto(0)); if (k === nz - 1) barra(i, nz, "x", alto(0));
      if (i === 0) barra(0, k, "z", alto(0)); if (i === p - 1) barra(p, k, "z", alto(0));
    } else quadro(i, k, alto(0));
    for (let a = 1; a <= t; a++) if (a === t || cel(i, k, a) === "piso" || i === sub) quadro(i, k, alto(a));
  }
  for (const [c, a] of nos) { const [i, k] = c.split("|").map(Number); por("coluna", [X(i), 0, Z(k)], { altura: a3(alto(a) + pt / 2), diametro: pc }, 0, C.coluna); }

  /* os pisos, a rede em todo lado aberto e a brincadeira de cada célula */
  const jogos = ["sacos", "triangulo", "rolos", "torre_espuma", "tunel", "pendulos"].filter((x) => !sem.has(x)); let seq = Math.floor(rnd() * 6), corSeq = 0;
  const espuma = () => C.espuma[corSeq++ % C.espuma.length];
    for (let i = 0; i < n; i++) for (let k = 0; k < nz; k++) for (let a = 0; a <= F; a++) {
    if (cel(i, k, a) !== "piso" && !(i === sub && k === 0)) continue;
    const y = alto(a), chao = a3(y + pt / 2 - 0.05), x = meioX(i), z = meioZ(k);
    if (i !== sub || a === 0 || a === F) por(i === sub && a === F ? "meio_piso" : "plataforma", [x, chao, z], { largura: a3(m - 0.02), profundidade: a3(mz - 0.02), espessura: 0.05 }, i === sub && a === F ? 180 : 0, C.pisos[a % C.pisos.length]);
    else por("meio_piso", [x, chao, z], { largura: a3(m - 0.02), profundidade: a3(mz - 0.02), espessura: 0.05 }, 180, C.pisos[a % C.pisos.length]);
    if (i === sub && a < F) por("meio_piso", [x, a3(y + TORRE.passo / 2), z], { largura: LV, profundidade: PV, espessura: 0.05 }, 0, C.pisos[1]);
    // os lados: rede, janela ou passagem
    const lados = [[i - 1, k, X(i), z, 90, PV], [i + 1, k, X(i + 1), z, 90, PV], [i, k - 1, x, Z(k), 0, LV], [i, k + 1, x, Z(k + 1), 0, LV]];
    for (const [vi, vk, px, pz, r, larg] of lados) {
      const v = cel(vi, vk, a);
      if (v === "piso" || v === "subida" || (a === 0 && (v === "piscina" || !v) && i !== sub)) continue;
      if (a === 0 && i === sub && k === 0 && pz === Z(1) && r === 0) continue; // a entrada da subida
      if (a === voo && i === 2 && k === 0 && r === 90 && vi === i - 1 && !sem.has("toboga")) continue; // a boca do tobogã
      if (a === 1 && i === p && k === 0 && vi === p - 1 && !sem.has("escorregador")) continue; // a saída do escorregador
      if (i === sub && p === sub && a === 1 && vi === sub - 1 && !sem.has("escorregador")) continue;
      const canto = a === F && r === 0 && pz === Z(k + 1) && (i === sub || rnd2(i + 5, k) < 0.4);
      if (canto) por("janela_x", [px, a3(y + pt / 2), pz], { largura: larg, altura: a3(TORRE.passo - pt) }, r, C.espuma[0], { cor2: C.coluna });
      else por("rede", [px, a3(y + pt / 2), pz], { largura: larg, altura: a3(TORRE.passo - pt) }, r, "#1f2937", { cor2: C.travessa });
    }
    if (i === sub) continue;
    const boca = a === voo && i === 2 && k === 0;
    const jogo = boca ? "" : jogos[seq++ % Math.max(1, jogos.length)], livre = a3(TORRE.passo - pt);
    if (jogo === "sacos") por("sacos", [x, a3(chao + 0.1), z], { largura: 0.4, altura: a3(livre - 0.06), quantidade: 1 }, 0, espuma());
    else if (jogo === "triangulo") por("triangulo", [x, a3(chao + 0.05), z], { largura: 0.6, altura: 0.36, profundidade: PV }, 0, espuma());
    else if (jogo === "rolos") for (const h of [0.34, 0.66]) por("rolo", [x, a3(chao + h), z], { comprimento: PV, diametro: 0.2 }, 90, espuma());
    else if (jogo === "torre_espuma") por("sacos", [x, a3(chao + 0.1), z], { largura: a3(LV * 0.75), altura: a3(livre - 0.06), quantidade: 2 }, 90, espuma());
    else if (jogo === "tunel") por("tunel_rede", [x, a3(chao + 0.06), z], { comprimento: a3(m * 0.94), diametro: 0.72 }, 0, espuma());
    else if (jogo === "pendulos") por("pendulos", [x, chao, z], { largura: a3(LV * 0.8), altura: livre, quantidade: 3 }, 0, espuma());
  }

  /* a piscina, as saias, o degrau e as descidas */
  const xp = (X(0) + X(p)) / 2, zp = (Z(0) + Z(nz)) / 2, lp = a3(p * m), dp = a3(nz * mz);
  por("piscina", [xp, 0, zp], { largura: a3(lp - 0.06), profundidade: a3(dp - 0.06), altura: 0.42 }, 0, C.saia[0]);
  for (let i = 0; i < p; i++) por("painel", [meioX(i), 0.02, Z(nz)], { largura: LV, altura: a3(TORRE.base - pt / 2 - 0.03), espessura: 0.03 }, 0, C.saia[1]);
  for (let k = 0; k < nz; k++) por("painel", [X(0), 0.02, meioZ(k)], { largura: PV, altura: a3(TORRE.base - pt / 2 - 0.03), espessura: 0.03 }, 90, C.saia[1]);
  por("degraus_espuma", [meioX(p - 1), 0, a3(Z(nz) + pc / 2 + 0.28)], { largura: 0.6, altura: 0.4, degraus: 2 }, 90, C.travessa);
  if (!sem.has("toboga")) {
    const R = Math.max(0.6, Math.min(0.68, mz - 0.42)), h = a3(alto(voo) + pt / 2);
    por("toboga", [X(2) - espelho * (R + 0.41), 0.1, a3(meioZ(0) + R)], { altura: a3(h - 0.1), raio: a3(R), voltas: voo === 2 ? 1 : 0.5, fechado: 1, espelhado: espelho > 0 ? 0 : 1 }, espelho > 0 ? 180 : 0, C.toboga, { cor2: C.espuma[1] });
    regras.push(`Tobogã de tubo fechado em duas cores: sai a ${cm(h)} m e desce dentro da piscina de bolinhas.`);
  }
  if (!sem.has("escorregador") && F >= 1) {
    const comp = a3(Math.min(1.9, (p - 2) * m + 0.35)), h = a3(alto(1) + pt / 2 - 0.36);
    por("escorregador", [a3(X(p) - espelho * comp / 2), 0.36, meioZ(0)], { comprimento: comp, altura: h, largura: a3(Math.min(0.8, PV)), fechado: 0 }, espelho > 0 ? 180 : 0, C.pisos[0] === C.travessa ? C.toboga : "#1d8fe0");
    regras.push(`Escorregador aberto da subida para a piscina, a ${cm(alto(1))} m.`);
  }
  const bloco = (nome, tipo, i0, i1, k0, k1, lv) => modulos.push({ nome, tipo, x0: a3(Math.min(X(i0), X(i1))), x1: a3(Math.max(X(i0), X(i1))), z0: Z(k0), z1: Z(k1), lv, topo: a3(alto(Math.min(TOPO, lv + 1)) + pt / 2) });
  bloco("Tobogã na piscina", "piscina", 0, 2, 0, nz, F); if (p > 2) bloco("Piscina de bolinhas", "piscina", 2, p, 0, nz, F); if (p < sub) bloco("Torre de brincar", "torre", p, sub, 0, nz, F); bloco("Subida", "subida", sub, n, 0, 1, F);
  const pisosEm = []; for (let a = voo; a <= F; a++) pisosEm.push(cm(alto(a)) + " m");
  regras.unshift(`${n} × ${nz} módulos de ${cm(m)} × ${cm(mz)} m de eixo a eixo, andares a ${pisosEm.join(" e ")}, topo a ${cm(alto(TOPO) + pt / 2)} m.`);
  regras.push("Subida em triângulos a cada meio andar; rede de proteção em todo lado aberto dos andares.");
  return { pecas, modulos: modulos.sort((a, b) => a.x0 - b.x0), regras, niveis: Array.from({ length: TOPO }, (_, a) => alto(a)), topo: a3(alto(TOPO) + pt / 2), perfil: pc, altura: a3(alto(TOPO) + pt / 2), titulo: "Brinquedão em torre" };
}

/* ---------------------------------------------------------------- a ilha kids: camas e piscina de cubos */
export function ilha(W, D, H, semente, op = {}) {
  const rnd = sorteio(semente), C = op.cores || TEMAS.mar.casa, pc = 0.08, pt = 0.08;
  const pecas = [], modulos = [];
  const por = (tipo, p, d, r, cor, extra) => pecas.push({ tipo, p: p.map(a3), r: ((r || 0) % 360 + 360) % 360, d, cor, ...(extra || {}) });
  const ATE = PADRAO.degrau, topo = Math.min(op.soCama ? 2.32 : 2.1, H - 0.1), base = 0.55;
  const util = D - pc;
  const nz = util - 2 * ATE >= 3 && !op.soCama ? 2 : 1;
  const zi = -D / 2 + pc / 2 + (nz === 2 ? ATE : 0), zfim = D / 2 - pc / 2 - ATE;
  const nx = op.soCama ? 1 : Math.max(1, Math.round((W - pc) / 1.88)), mx = (W - pc) / nx, mz = (zfim - zi) / nz;
  const X = (i) => a3(-W / 2 + pc / 2 + i * mx), Z = (k) => a3(zi + k * mz);
  for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) por("coluna", [X(i), 0, Z(k)], { altura: a3(topo), diametro: pc }, 0, C.coluna);
  for (const y of [base - pt, topo - pt]) {
    for (let k = 0; k <= nz; k++) for (let i = 0; i < nx; i++) por("barra", [(X(i) + X(i + 1)) / 2, a3(y), Z(k)], { comprimento: a3(mx), diametro: pt }, 0, C.travessa);
    for (let i = 0; i <= nx; i++) for (let k = 0; k < nz; k++) por("barra", [X(i), a3(y), (Z(k) + Z(k + 1)) / 2], { comprimento: a3(mz), diametro: pt }, 90, C.travessa);
  }
  const troca = rnd() < 0.5 ? 1 : 0;
  let camas = 0, cubos = 0;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const cama = op.soCama || (i + troca) % 2 === 0, x = (X(i) + X(i + 1)) / 2, z = (Z(k) + Z(k + 1)) / 2, cor = C.saia[(i + k) % C.saia.length];
    if (cama) { por("cama", [x, 0, z], { largura: a3(mx - pc), profundidade: a3(mz - pc), altura: base }, 0, cor); camas++; } else { por("espuma", [x, 0, z], { largura: a3(mx - pc), profundidade: a3(mz - pc), altura: base }, 0, cor); cubos++; }
    const lados = [];
    if (k === nz - 1) lados.push([x, Z(nz), mx, 0]);
    if (k === 0) lados.push([x, Z(0), mx, 0]);
    if (i === 0) lados.push([X(0), z, mz, 90]);
    if (i === nx - 1) lados.push([X(nx), z, mz, 90]);
    for (const [px, pz, l, r] of lados) por("painel", [px, 0.02, pz], { largura: a3(l - pc), altura: a3(base - pt - 0.04), espessura: 0.03 }, r, cor);
    const frente = k === nz - 1;
    por("degraus_espuma", [x, 0, a3(frente ? Z(nz) + pc / 2 + 0.3 * 0.7 : Z(0) - pc / 2 - 0.21)], { largura: 0.55, altura: 0.44, degraus: 1 }, frente ? 90 : 270, C.saia[(i + k) % C.saia.length]);
    modulos.push({ nome: cama ? "Cama elástica" : "Piscina de cubos", tipo: cama ? "cama" : "espuma", x0: X(i), x1: X(i + 1), z0: Z(k), z1: Z(k + 1), lv: 0, topo });
  }
  // a tela em volta e a testeira
  for (let i = 0; i < nx; i++) por("friso", [(X(i) + X(i + 1)) / 2, a3(topo - pt - 0.34), a3(Z(nz))], { largura: a3(mx - pc), altura: 0.34 }, 0, C.pisos[0]);
  for (const x of [X(0), X(nx)]) for (let k = 0; k < nz; k++) por("rede", [x, base, (Z(k) + Z(k + 1)) / 2], { largura: a3(mz - pc), altura: a3(topo - base - pt) }, 90, "#1f2937", { cor2: C.travessa });
  return { pecas, modulos, regras: [`${nx * nz} módulos de ${cm(mx)} × ${cm(mz)} m: ${camas} de cama elástica e ${cubos} de piscina de cubos, altura ${cm(topo)} m.`, "Degrau de espuma em cada módulo e saia estofada em volta."],
    niveis: [0, base], topo, perfil: pc, altura: topo, titulo: "Ilha kids" };
}
/** A cama elástica avulsa, com a armação em volta (1,89 x 1,45 m de eixo a eixo no .3ds da casa). */
export const camaKids = (W, D, H, semente, op = {}) => ({ ...ilha(W, D, Math.min(H, 2.45), semente, { ...op, soCama: true }), titulo: "Cama elástica kids" });

/* ---------------------------------------------------------------- o brinquedão com lojinhas (Kid Play) */
/** As lojinhas na ordem dos números da peça `loja` (o desenho de cada uma: arquiteto/lojas.js). */
export const LOJAS_DA_VILA = ["mercadinho", "petshop", "cozinha", "hospital", "oficina", "sorveteria", "salao", "pizzaria", "estudio", "foguete"];
export const NOMES_DAS_LOJAS = { mercadinho: "Mercadinho", petshop: "Pet Shop", cozinha: "Cozinha", hospital: "Médico", oficina: "Oficina", sorveteria: "Sorveteria", salao: "Salão", pizzaria: "Pizzaria", estudio: "Estúdio", foguete: "Espacial" };
/** Os painéis da frente do andar de cima, na ordem dos números da peça `painel_arte`. */
export const ARTES = ["liso", "discos", "planeta", "furado", "marca", "boca", "estrelas", "arcoiris"];
export const VILA = { coluna: 0.1, travessa: 0.09, base: 0.09, piso: 2.1, guarda: 1.09, loja: 1.8, descida: 1.3 };
/**
 * O brinquedão com lojinhas no térreo: a torre de ondas (a subida), a fila de lojas de faz de conta com
 * o andar de brincar por cima e a torre do tobogã na outra ponta. Com fundo de sobra (3,4 m), as ondas
 * viram a esquina e o brinquedo fica em L. `op`: { cores, sem, lojas: [chaves], texto (a placa do meio) }.
 */
export function vila(W, D, H, semente, op = {}) {
  const rnd = sorteio(semente), C = op.cores || TEMAS.moderno.casa, sem = new Set(op.sem || []), V = VILA, pc = V.coluna, pt = V.travessa;
  const pecas = [], modulos = [], por = (tipo, p, d, r, cor, extra) => pecas.push({ tipo, p: p.map(a3), r: ((r || 0) % 360 + 360) % 360, d, cor, ...(extra || {}) });
  const yp = a3(Math.min(V.piso, H - 0.95)), topo = a3(Math.min(H, yp + V.guarda)), alLoja = a3(Math.min(V.loja, yp - 0.24)), PRETO = "#17191e", REDE = "#0d0f13", ferro = op.ferro || PRETO;
  const emL = D >= 3.4 && !sem.has("ondas"), fil = a3(Math.min(1.35, Math.max(0.95, emL ? 1.2 : D - V.descida))), z0 = a3(-D / 2 + pc / 2), z1 = a3(z0 + fil), zf = a3(D / 2 - pc / 2), lado = op.lado || (rnd() < 0.5 ? -1 : 1);
  const temTubo = !sem.has("toboga"), temOndas = !sem.has("ondas"), util = W - pc, lt = temTubo ? a3(Math.min(1.35, Math.max(1.1, util * 0.17))) : 0, lo = temOndas ? (emL ? a3(Math.min(1.7, Math.max(1.2, util * 0.2))) : a3(Math.min(2.1, Math.max(1.25, util * 0.24)))) : 0;
  const n = Math.max(1, Math.round((util - lt - lo) / 1.2)), ml = (util - lt - lo) / n;
  // x em metros a partir da ponta das ondas; `lado` espelha
  const X = (u) => a3(lado * (-W / 2 + pc / 2 + u)), feitos = new Set(), nos = new Map(), no = (x, z, a) => { const k = x + "|" + z; nos.set(k, { x, z, a: Math.max(a, (nos.get(k) || {}).a || 0) }); };
  const bx = (ua, ub, y, z) => { const k = `x${a3(ua)}|${a3(ub)}|${y}|${z}`; if (feitos.has(k)) return; feitos.add(k); por("barra", [(X(ua) + X(ub)) / 2, a3(y - pt / 2), z], { comprimento: a3(Math.abs(ub - ua)), diametro: pt }, 0, ferro); };
  const bz = (u, y, za, zb) => { const k = `z${a3(u)}|${y}|${za}|${zb}`; if (feitos.has(k)) return; feitos.add(k); por("barra", [X(u), a3(y - pt / 2), (za + zb) / 2], { comprimento: a3(Math.abs(zb - za)), diametro: pt }, 90, ferro); };
  const redeX = (ua, ub, ya, yb, z) => por("rede", [(X(ua) + X(ub)) / 2, a3(ya), z], { largura: a3(ub - ua - pc), altura: a3(yb - ya) }, 0, REDE, { cor2: ferro }), redeZ = (u, za, zb, ya, yb) => por("rede", [X(u), a3(ya), (za + zb) / 2], { largura: a3(zb - za - pc), altura: a3(yb - ya) }, 90, REDE, { cor2: ferro });
  const luz = (x, y, z, comp, r) => { if (!sem.has("luz")) por("fita_led", [x, y, z], { comprimento: a3(comp) }, r, "#ffb35c"); };
  const zm = (z0 + z1) / 2, niveis = [0, V.base, yp], us = [lo]; for (let i = 1; i <= n; i++) us.push(a3(lo + i * ml)); if (temTubo) us.push(a3(util));
  const quadro = (ua, ub, za, zb, y) => { bx(ua, ub, y, za); bx(ua, ub, y, zb); bz(ua, y, za, zb); bz(ub, y, za, zb); };

  /* a fila de lojas e o andar de cima */
  const pedidas = (op.lojas || []).filter((k) => LOJAS_DA_VILA.includes(k)), outras = LOJAS_DA_VILA.filter((k) => !pedidas.includes(k)), fila = []; for (let i = 0; i < n; i++) fila.push(pedidas[i % Math.max(1, pedidas.length)] || outras[i % outras.length]);
  if (lado < 0) fila.reverse();
  const meio = Math.floor((n - 1) / 2) + (n > 3 && lado > 0 ? 1 : 0), roda = ["planeta", "furado", "discos", "liso", "furado", "estrelas", "discos"]; let qual = 0;
  for (let i = 0; i < n; i++) {
    const ua = us[i], ub = us[i + 1], uc = (ua + ub) / 2, x = X(uc), arte = i === meio && !sem.has("placa") ? "marca" : roda[qual++ % roda.length];
    for (const u of [ua, ub]) for (const z of [z0, z1]) no(X(u), z, topo);
    quadro(ua, ub, z0, z1, V.base); quadro(ua, ub, z0, z1, yp); quadro(ua, ub, z0, z1, topo); bx(ua, ub, a3(alLoja + 0.12), z1);
    const dl = a3(Math.min(0.92, fil - 0.1)); por("loja", [x, 0.095, a3(z1 - dl / 2 + 0.02)], { largura: a3(ml - pc - 0.01), altura: a3(alLoja - 0.06), profundidade: dl, loja: LOJAS_DA_VILA.indexOf(fila[i]) }, 0, C.pisos[0]);
    por("plataforma", [x, a3(yp + 0.03), zm], { largura: a3(ml - 0.02), profundidade: a3(fil - 0.02), espessura: 0.05 }, 0, C.pisos[i % 2 ? 1 : 0]);
    por("painel_arte", [x, a3(yp + 0.06), a3(z1 + 0.01)], { largura: a3(ml - pc), altura: a3(topo - yp - pt - 0.08), arte: ARTES.indexOf(arte) }, 0, arte === "marca" ? PRETO : C.pisos[0], { cor2: arte === "furado" ? C.pisos[1] : arte === "liso" ? C.pisos[0] : C.espuma[1], ...(arte === "marca" ? { texto: op.texto || "KID PLAY" } : {}) });
    redeX(ua, ub, a3(yp + 0.05), a3(topo - pt), z0); redeX(ua, ub, a3(alLoja + 0.14), a3(yp - pt), z1); por("teto_rede", [x, a3(topo - 0.05), zm], { largura: a3(ml - pc), profundidade: a3(fil - pc) }, 0, REDE);
    luz(x, a3(yp - pt - 0.015), a3(z1 + 0.035), ml - 0.04, 0);
    // o que se brinca lá em cima
    const jogo = ["triangulo", "sacos", "rolo", "nada"][(i + Math.floor(semente)) % 4]; if (jogo === "sacos" && !sem.has("sacos")) por("sacos", [x, a3(yp + 0.18), zm], { largura: a3(ml * 0.5), altura: a3(topo - yp - 0.36), quantidade: 2 }, 90, C.espuma[2]); else if (jogo === "triangulo") por("triangulo", [x, a3(yp + 0.055), zm], { largura: 0.5, altura: 0.3, profundidade: a3(fil - 0.2) }, 0, C.espuma[2]); else if (jogo === "rolo") por("rolo", [x, a3(yp + 0.3), zm], { comprimento: a3(fil - pc), diametro: 0.2 }, 90, C.espuma[3]);
    modulos.push({ nome: NOMES_DAS_LOJAS[fila[i]], tipo: "loja", x0: Math.min(X(ua), X(ub)), x1: Math.max(X(ua), X(ub)), z0, z1, lv: 1, topo });
  }

  /* a torre do tobogã */
  if (temTubo) {
    const ua = us[n], ub = us[n + 1], uc = (ua + ub) / 2, x = X(uc), av = a3(D / 2 - z1 - 0.02), am = a3(topo - yp - pt - 0.08);
    for (const u of [ua, ub]) for (const z of [z0, z1]) no(X(u), z, topo); quadro(ua, ub, z0, z1, V.base); quadro(ua, ub, z0, z1, yp); quadro(ua, ub, z0, z1, topo);
    for (const y of [V.base, yp]) por("plataforma", [x, a3(y + 0.03), zm], { largura: a3(lt - 0.02), profundidade: a3(fil - 0.02), espessura: 0.05 }, 0, C.pisos[0]);
    por("painel_arte", [x, a3(yp + 0.06), a3(z1 + 0.01)], { largura: a3(lt - pc), altura: am, arte: ARTES.indexOf("boca") }, 0, C.pisos[0], { cor2: PRETO });
    por("tubo_s", [x, 0, z1], { altura: a3(yp + 0.06), avanco: av, desvio: a3(Math.min(0.42, lt * 0.3)), diametro: a3(Math.min(0.72, am - 0.1)), espelhado: lado > 0 ? 0 : 1 }, 0, C.toboga, { cor2: C.pisos[0] });
    por("painel_arte", [X(ub), a3(yp + 0.06), zm], { largura: a3(fil - pc), altura: am, arte: ARTES.indexOf("discos") }, 90, C.pisos[0], { cor2: C.espuma[1] });
    redeZ(ub, z0, z1, 0.12, a3(yp - pt)); redeX(ua, ub, 0.12, a3(yp - pt), z0); redeX(ua, ub, a3(yp + 0.05), a3(topo - pt), z0); por("teto_rede", [x, a3(topo - 0.05), zm], { largura: a3(lt - pc), profundidade: a3(fil - pc) }, 0, REDE); luz(x, a3(yp - pt - 0.015), a3(z1 + 0.035), lt - 0.04, 0);
    modulos.push({ nome: "Torre do tobogã", tipo: "torre", x0: Math.min(X(ua), X(ub)), x1: Math.max(X(ua), X(ub)), z0, z1: a3(D / 2), lv: 1, topo });
  }

  /* a torre das ondas: a subida, de onda em onda; em L, ela vem pela lateral até a frente */
  if (temOndas) {
    const ua = 0, ub = lo, uc = lo / 2, x = X(uc), partes = emL ? Math.max(2, Math.round((zf - z0) / 1.25)) : 1, zs = emL ? [z0, ...Array.from({ length: partes }, (_, i) => (i === 0 ? z1 : a3(z1 + ((zf - z1) * i) / (partes - 1))))] : [z0, z1];
    for (let k = 0; k < zs.length - 1; k++) {
      const za = zs[k], zb = zs[k + 1], zc = (za + zb) / 2, prof = zb - za; for (const u of [ua, ub]) for (const z of [za, zb]) no(X(u), z, topo); quadro(ua, ub, za, zb, V.base); quadro(ua, ub, za, zb, topo); bz(ua, yp, za, zb); if (k) bz(ub, yp, za, zb); else bz(ub, yp, za, zb); bx(ua, ub, yp, za); if (k === zs.length - 2) bx(ua, ub, yp, zb);
      por("plataforma", [x, 0.12, zc], { largura: a3(lo - 0.02), profundidade: a3(prof - 0.02), espessura: 0.05 }, 0, C.pisos[0]);
      // as ondas: metade da largura cada uma, trocando de lado
      const eixoX = !emL, comp = eixoX ? lo : prof, larg = eixoX ? prof : lo, q = Math.max(3, Math.round((yp - 0.3) / 0.36)), v = emL ? 0.7 : 0.62; for (let i = 0; i < q; i++) { const y = a3(0.36 + ((yp - 0.42) * i) / (q - 1) + (k % 2) * 0.1), s = (i + k) % 2 ? 1 : -1, c = a3((comp - pc) * v), desl = (s * (comp - pc - c)) / 2; por("onda", eixoX ? [x + lado * desl, y, zc] : [x, y, zc + desl], { comprimento: c, largura: a3(larg - pc), amplitude: 0.09 }, eixoX ? 0 : 90, C.espuma[i % C.espuma.length], { cor2: ferro }); }
      redeZ(ua, za, zb, 0.12, a3(yp - pt)); redeZ(ua, za, zb, a3(yp + 0.02), a3(topo - pt)); if (k) { redeZ(ub, za, zb, 0.12, a3(yp - pt)); redeZ(ub, za, zb, a3(yp + 0.02), a3(topo - pt)); } if (!k) { redeX(ua, ub, 0.12, a3(yp - pt), z0); redeX(ua, ub, a3(yp + 0.02), a3(topo - pt), z0); } por("teto_rede", [x, a3(topo - 0.05), zc], { largura: a3(lo - pc), profundidade: a3(prof - pc) }, 0, REDE);
      if (k === zs.length - 2) { redeX(ua, ub, a3(yp * 0.5), a3(yp - pt), zb); redeX(ua, ub, a3(yp + 0.02), a3(topo - pt), zb); luz(x, 0.03, a3(zb + 0.06), lo - 0.1, 0); por("degraus_espuma", [x, 0, a3(Math.min(D / 2 - 0.16, zb + pc / 2 + 0.2))], { largura: 0.8, altura: 0.3, degraus: 1 }, 90, C.pisos[1]); }
    }
    modulos.push({ nome: "Subida das ondas", tipo: "ondas", x0: Math.min(X(ua), X(ub)), x1: Math.max(X(ua), X(ub)), z0, z1: zs[zs.length - 1], lv: 1, topo });
  }
  for (const { x, z, a } of nos.values()) por("coluna", [x, 0, z], { altura: a3(a), diametro: pc }, 0, ferro);
  const nomes = [...new Set(fila)].map((k) => NOMES_DAS_LOJAS[k]);
  return { pecas, modulos: modulos.sort((a, b) => a.x0 - b.x0), niveis, topo, perfil: pc, altura: topo, lado, titulo: "Brinquedão com lojinhas",
    regras: [`${n} ${n > 1 ? "lojinhas" : "lojinha"} no térreo (${nomes.join(", ")}), de ${cm(ml)} m cada, com o andar de brincar a ${cm(yp)} m e o topo a ${cm(topo)} m.`, temOndas ? `Subida por ondas furadas, trocando de lado${emL ? ", em L pela lateral" : ""}.` : "", temTubo ? `Tobogã de tubo saindo a ${cm(yp)} m, com a chegada na frente.` : "", "Rede em todo lado aberto do andar de cima e no teto.", "Luz de LED por baixo do andar de cima e dentro de cada lojinha."].filter(Boolean) };
}

/* ---------------------------------------------------------------- os campos e as quadras */
/** Cada esporte: o piso (cor e a segunda cor), as linhas, o que vai nas pontas e no meio. */
export const ESPORTES = {
  futebol: { nome: "Campo de futebol", piso: ["#2f9e44", "#38b04f"], linha: "#ffffff", gol: 1, texto: "grama sintética" },
  futsal: { nome: "Quadra de futsal", piso: ["#1f6fb2", "#e07b39"], linha: "#ffffff", gol: 1, texto: "piso esportivo" },
  basquete: { nome: "Quadra de basquete", piso: ["#d99a5b", "#b4532a"], linha: "#ffffff", cesta: 1, texto: "piso esportivo" },
  volei: { nome: "Quadra de vôlei", piso: ["#e8a13a", "#2a7ab8"], linha: "#ffffff", rede: 1, texto: "piso esportivo" },
  poli: { nome: "Quadra poliesportiva", piso: ["#2b8a5a", "#c2563a"], linha: "#ffffff", gol: 1, cesta: 1, texto: "piso esportivo" },
  areia: { nome: "Quadra de areia", piso: ["#e9d3a1", "#e2c88f"], linha: "#1d4ed8", rede: 1, texto: "areia tratada" },
};
/** As linhas do piso, em metros, com o meio em (0, 0): [{ k: "ret"|"cheio", x, z, w, d }, { k: "arco", x, z, r, de, ate }]. */
export function linhasDoCampo(esporte, L, P) {
  const l = [], m = Math.min(0.3, L * 0.03), w = L - 2 * m, d = P - 2 * m, ret = (x, z, a, b) => l.push({ k: "ret", x, z, w: a, d: b }), arco = (x, z, r, de = 0, ate = 360) => l.push({ k: "arco", x, z, r, de, ate });
  ret(0, 0, w, d); l.push({ k: "ret", x: 0, z: 0, w: 0, d });
  const R = Math.min(3, d * 0.17);
  if (esporte === "futebol" || esporte === "futsal" || esporte === "poli") {
    arco(0, 0, R); arco(0, 0, 0.06);
    for (const s of [-1, 1]) {
      if (esporte === "futsal") { const r = Math.min(6, d * 0.33); arco(s * (w / 2), 0, r, s > 0 ? 90 : -90, s > 0 ? 270 : 90); arco(s * (w / 2 - r), 0, 0.05); } else { const a = Math.min(w * 0.16, 5.5), b = Math.min(d * 0.62, 11), c = a * 0.42; ret(s * (w / 2 - a / 2), 0, a, b); ret(s * (w / 2 - c / 2), 0, c, b * 0.55); arco(s * (w / 2 - a * 0.68), 0, 0.05); arco(s * (w / 2 - a), 0, Math.min(R * 0.7, b * 0.24), s > 0 ? 90 : -90, s > 0 ? 270 : 90); }
      for (const z of [-1, 1]) arco((s * w) / 2, (z * d) / 2, 0.35, s > 0 ? (z > 0 ? 180 : 90) : z > 0 ? 270 : 0, s > 0 ? (z > 0 ? 270 : 180) : z > 0 ? 360 : 90);
    }
  }
  if (esporte === "basquete" || esporte === "poli") {
    if (esporte === "basquete") arco(0, 0, Math.min(1.8, d * 0.13));
    for (const s of [-1, 1]) { const a = Math.min(5.8, w * 0.2), b = Math.min(4.9, d * 0.34), r = Math.min(6.75, d * 0.44); if (esporte === "basquete") { ret(s * (w / 2 - a / 2), 0, a, b); arco(s * (w / 2 - a), 0, b * 0.36); } arco(s * (w / 2 - Math.min(1.5, w * 0.05)), 0, r, s > 0 ? 90 : -90, s > 0 ? 270 : 90); }
  }
  if (esporte === "volei") for (const s of [-1, 1]) l.push({ k: "ret", x: (s * w) / 6, z: 0, w: 0, d });
  return l;
}
/** Um campo ou uma quadra: o piso com as linhas, os gols (ou as cestas, ou a rede) e a tela em volta, com a entrada na frente. */
export function campo(W, D, H, semente, op = {}) {
  const E = ESPORTES[op.esporte] ? op.esporte : "futebol", e = ESPORTES[E], C = op.cores || TEMAS.cidade.casa, sem = op.sem || [], pecas = [], modulos = [];
  const por = (tipo, p, d, r, cor, extra) => pecas.push({ tipo, p: p.map(a3), r: ((r || 0) % 360 + 360) % 360, d, cor, ...(extra || {}) });
  const pc = 0.1, tela = !sem.includes("tela"), at = a3(Math.max(1, Math.min(op.tela || 3, H - 0.1))), L = a3(tela ? W - 2 * pc : W), P = a3(tela ? D - 2 * pc : D), giraEmPe = P > L * 1.15;
  // o campo corre no lado maior
  const cx = giraEmPe ? P : L, cz = giraEmPe ? L : P, g = giraEmPe ? 90 : 0, pt = (x, z) => (giraEmPe ? [z, 0, -x] : [x, 0, z]);
  por("campo", [0, 0, 0], { largura: cx, profundidade: cz, linhas: Object.keys(ESPORTES).indexOf(E) }, g, op.piso || e.piso[0], { cor2: op.piso2 || e.piso[1] });
  const lg = a3(Math.min(3, Math.max(1.2, cz * 0.3))), ag = a3(Math.min(2.1, Math.max(1, lg * 0.66), H - 0.3));
  if (e.gol && !sem.includes("gol")) for (const s of [-1, 1]) por("gol", pt(s * (cx / 2 - 0.42), 0), { largura: lg, altura: ag }, (s < 0 ? 90 : 270) + g, "#ffffff");
  const alto = a3(Math.min(3.05, Math.max(1.8, Math.min(H - 0.9, cx > 14 ? 3.05 : 2.6))));
  if (e.cesta && !sem.includes("cesta")) for (const s of [-1, 1]) por("tabela", pt(s * (cx / 2 - (e.gol ? 0.16 : 0.75)), 0), { altura: alto }, (s < 0 ? 90 : 270) + g, C.travessa);
  if (e.rede && !sem.includes("rede")) por("rede_volei", [0, 0, 0], { largura: a3(cz - 0.4), altura: a3(Math.min(2.2, H - 0.3)) }, 90 + g, C.coluna, { cor2: C.travessa });
  const niveis = [0];
  let vaos = 0;
  if (tela) {
    // as colunas e a tela em volta; a entrada (dois vãos do meio, na frente) fica aberta
    const nx = Math.max(2, Math.round((W - pc) / 2.4)), nz = Math.max(1, Math.round((D - pc) / 2.4)), mx = (W - pc) / nx, mz = (D - pc) / nz, X = (i) => a3(-W / 2 + pc / 2 + i * mx), Z = (k) => a3(-D / 2 + pc / 2 + k * mz), meio = Math.floor((nx - 1) / 2), aba = at > 1.6 && !sem.includes("aba") ? 0.8 : 0;
    const lado = (x, z, comp, r, aberto) => { por("barra", [x, a3(at - 0.09), z], { comprimento: a3(comp), diametro: 0.08 }, r, C.travessa); if (aberto) return; vaos++; if (aba) por("painel", [x, 0.02, z], { largura: a3(comp - pc), altura: aba, espessura: 0.03 }, r, C.pisos[vaos % 2]); por("rede", [x, a3(aba + 0.02), z], { largura: a3(comp - pc), altura: a3(at - 0.1 - aba) }, r, op.corDaRede || "#1f2937", { cor2: C.travessa }); };
    for (let i = 0; i <= nx; i++) for (const k of [0, nz]) por("coluna", [X(i), 0, Z(k)], { altura: at, diametro: pc }, 0, C.coluna);
    for (let k = 1; k < nz; k++) for (const i of [0, nx]) por("coluna", [X(i), 0, Z(k)], { altura: at, diametro: pc }, 0, C.coluna);
    for (let i = 0; i < nx; i++) { lado(a3((X(i) + X(i + 1)) / 2), Z(0), mx, 0); lado(a3((X(i) + X(i + 1)) / 2), Z(nz), mx, 0, i === meio); }
    for (let k = 0; k < nz; k++) for (const i of [0, nx]) lado(X(i), a3((Z(k) + Z(k + 1)) / 2), mz, 90);
  }
  modulos.push({ nome: e.nome, tipo: "campo", x0: -L / 2, x1: L / 2, z0: -P / 2, z1: P / 2, lv: 0, topo: tela ? at : 0.05 });
  return { pecas, modulos, niveis, topo: tela ? at : ag, perfil: pc, altura: Math.max(tela ? at : 0, e.cesta && !sem.includes("cesta") ? alto + 0.75 : ag), titulo: `${e.nome} ${cm(W)} × ${cm(D)} m`,
    regras: [`${e.nome} de ${cm(cx)} × ${cm(cz)} m, em ${e.texto}.`, e.gol && !sem.includes("gol") ? `Dois gols de ${cm(lg)} × ${cm(ag)} m, com rede.` : "", e.cesta && !sem.includes("cesta") ? `Duas tabelas, aro a ${cm(alto)} m.` : "", e.rede && !sem.includes("rede") ? "Rede no meio, com postes estofados." : "", tela ? `Tela de ${cm(at)} m em volta, com a entrada na frente.` : "Sem tela em volta."].filter(Boolean) };
}
export const DA_CASA = { blocos: montarBlocos, parque: montarOParque, mundo: montarOMundo, vila, linha, brinquedao: torre, kids: ilha, camakids: camaKids, campo };
export const OPCOES_DA_LINHA = { toboga: "Tobogã", escorregador: "Escorregador", cama: "Cama elástica", rampa: "Rampa de rolos", roda: "Roda", ondas: "Ondas de rede", sacos: "Sacos", rolos: "Rolos", tunel: "Túnel", janela: "Mirante" };
