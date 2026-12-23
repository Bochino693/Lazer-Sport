# Brinquedão Modelo 1 — o objeto 3D

O `.glb` que a Arena 3D e o Montar espaço usam
(`core/static/site/arena/modelos/brinquedao-modelo-1.glb`) e as fotos do 3D
(`.../brinquedao-modelo-1/frente.webp`, `lado_esquerdo.webp`,
`lado_direito.webp`) saem daqui. É o brinquedão da floresta: a cama elástica
à esquerda, o miolo recuado de dois andares e a piscina de bolinhas com o
tobogã em espiral à direita.

## De onde vem cada parte

Não há `.3ds` da fábrica: a montagem sai da única foto do produto no site, de
frente. O tamanho é o do cadastro: **2,60 m de altura × 7,00 m de comprimento
× 2,00 m de profundidade**, com o tapete e os degraus dentro dele.

1. **Pela foto** — os módulos de 1 m (6 m de tubos), as colunas, as alturas de
   cada piso, a cama elástica e a piscina avançadas, os arcos e os degraus de
   entrada, a prancha triangular, o saco azul, a chapa amarela furada, os dois
   rolos entre os postes, o painel laranja e o tobogã, as cores.
2. **Estimado** — a divisão da profundidade. Lida na foto, a estrutura parece
   ter 2 m só de tubos, com os degraus para fora; para caber nos 2,00 m do
   cadastro ela ficou com 1,60 m (duas fileiras de 0,80 m), mais os degraus.
   Vale confirmar com a fábrica.
3. **Completado** — as costas do painel de fundo, os lados e o piso de cima
   não aparecem na foto. As telas de proteção estão no texto do produto e não
   se veem na foto: foram postas nos lados abertos.
4. **Desenho nosso** — a floresta do fundo e a raposinha do painel. A figura
   que aparece na foto não foi copiada.

## Como refazer

`node ../gerar_glb.cjs brinquedao-modelo-1` (precisa do playwright e do
`gltfpack`). As conferências (`v-*.jpg`) saem nesta pasta e não vão para o
repositório. As fotos do site são no showroom:
`node ../../categorias/gerar.cjs vista:brinquedao-modelo-1:frente` (e `lado_esquerdo`,
`lado_direito`) e depois `compor.py`. O tamanho e a montagem são conferidos por
`core/tests_brinquedao_modelo_1.py`; o passeio, por `core/tests_js/passeio.mjs`
(os pontos estão em `caminhos.js`, nas coordenadas do `montar.js`: `M1`).
