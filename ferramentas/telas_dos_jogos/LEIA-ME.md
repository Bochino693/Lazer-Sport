# As telas e os letreiros dos quatro simuladores kids

O Montar espaço kids 3D mostra Sky Kids, Speed Kids, Moto Jet Kids e Aqua Kids com o jogo de verdade
rolando na tela e a marca do jogo no letreiro. As imagens moram em
`sistema_interno/static/interno/arquiteto/maquinas/simulador-{aviao,carro,moto,lancha}/`:

| arquivo | o que é |
|---|---|
| `tela.webp` | a imagem parada (foto, folha, `.glb`, quem pediu menos movimento) |
| `jogo.webp` | 40 quadros da partida, em 5 colunas por 8 linhas, a 10 por segundo |
| `jogo-leve.webp` | a mesma tira, menor, para o aparelho fraco |
| `letreiro.webp` | o letreiro com a marca do jogo |

Para refazer (o jogo mudou):

1. Copie o repositório do jogo (`air-beta`, `car-beta`, `moto-beta`, `lancha-beta`) para uma pasta de rascunho.
   Nunca mexa no original.
2. Na cópia, ponha `filmar.gd` e registre em `project.godot`, em `[autoload]`: `Filmar="*res://filmar.gd"`.
   No script do jogo, troque `PRECARREGAR` e `SUAVIZAR` para `false` (sem placa de vídeo o anti-serrilhado
   congela a imagem 3D).
3. Abra a cópia uma vez no editor do Godot 3.6, para importar as imagens, e rode:
   `SAIDA=<filmes>/aviao TEMA=0 TOTAL=110 ESPERA=6 SEMENTE=7 godot --fixed-fps 30 --resolution 640x360 --path .`
   As pastas de `<filmes>` são `aviao`, `carro`, `moto` e `lancha`.
4. `python letreiros.py <pasta dos repositórios> <letreiros>` e
   `python tiras.py <filmes> <letreiros> ../../sistema_interno/static/interno/arquiteto/maquinas`
   (pedem Pillow e NumPy).
5. Suba `VERSAO` em `maquinas3d.js` e `VERSAO_DAS_IMAGENS` em `arquiteto/fila_3d.py`, juntas.
