# Kid Play — o objeto 3D

O `.glb` que a Arena 3D e o Montar espaço usam
(`core/static/site/arena/modelos/kid-play.glb`) e as fotos do 3D
(`.../kid-play/frente.webp`, `lado_esquerdo.webp`, `lado_direito.webp`) saem
daqui. É o brinquedão de colunas claras e travessas verdes com fita de LED.

## As medidas são ESTIMADAS

O cadastro não tem a medida do Kid Play e não há `.3ds` da fábrica. O objeto
sai da foto do produto, com o módulo de cerca de 1 m das outras montagens:
**3,00 m de altura × 9,90 m de largura × 3,20 m de fundo**, com o tapete e os
colchões. A câmera da foto foi ajustada em 35 encontros de tubos: as
proporções batem em cerca de 5%; o que a foto não diz é a escala. Por isso o
`MODELOS_3D` traz `"estimada": True`, e o Arquiteto escreve isso ao lado da
medida. Quando a fábrica disser a de verdade, é trocar as constantes do começo
do `montar.js`, gerar de novo e tirar o `estimada`.

## O que a foto mostra e o que foi completado

1. **Pela foto** — a torre aberta com a bola amarela, o corpo de dois andares,
   o rolo vermelho vazado, as rodas amarelas, o tobogã em gomos laranja,
   amarelo e vermelho com o colchão, o escorregador duplo azul com o dele, as
   duas rampas com quatro pegas cada (nas cores e na ordem da foto), a ponta
   com o boneco vermelho e o tapete de cantos redondos.
2. **Completado** — as costas, o interior atrás do tobogã, a passagem do 2º
   andar para o do meio (um vão com um bloco de degrau) e as redes na frente
   do andar alto, que a foto não deixa ver: sem elas a altura ficava aberta.
3. **Fora** — o salão da foto (o letreiro, os balões, as mesas) não é do
   produto. O painel do 2º andar, que na foto não dá para ler, é desenho nosso.

## Como refazer

`node ../gerar_glb.cjs kid-play` (precisa do playwright e do
`gltfpack`). As conferências (`v-*.jpg`) saem nesta pasta e não vão para o
repositório. As fotos do site são no showroom:
`node ../../categorias/gerar.cjs vista:kid-play:frente` (e `lado_esquerdo`,
`lado_direito`) e depois `compor.py`. O tamanho e a montagem são conferidos por
`core/tests_brinquedao_modelo_1.py`; o passeio, por `core/tests_js/passeio.mjs`
(os pontos estão em `caminhos.js`, nas coordenadas do `montar.js`: `KP`).
