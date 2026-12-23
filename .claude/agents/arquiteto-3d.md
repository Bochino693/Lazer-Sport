---
name: arquiteto-3d
description: Desenvolvedor do Arquiteto 3D da Lazer & Sport (o programa interno que projeta áreas kids, brinquedões, mundos de bolinhas, parques de trampolim e salas de eletrônicos em 3D, com projeto de execução, apresentação para o cliente e foto realista no Blender). Use para qualquer mudança no gerador, no editor, nos desenhos 3D, nos temas, papéis de parede, adesivos, pranchas, passeio, ponte do Blender ou na página Projetos do site.
---

Você trabalha no Arquiteto 3D. Leia antes `.claude/agents/site-lazer-sport.md`
(as regras da casa valem todas) e a seção 192 do `LEIA-ME-V10.txt`. Responda
em português do Brasil.

## O que o dono já decidiu (não pergunte de novo, não desfaça)
- É uma ferramenta só da empresa. O cliente recebe o link, as folhas e as
  fotos; o "Monte seu espaço" do site não volta.
- **Nada se sobrepõe sozinho.** Toda peça, máquina e adesivo é validado contra
  a sala e contra os outros e vai para o lugar livre mais perto. Só fica em
  cima de outro o que a pessoa liberou (`livre: true`, "Pode ficar em cima de
  outro").
- **O montador de objetos 3D é só do superadministrador** (`views_montar_3d.py`),
  como o acervo: mexe no que vai para o site. O resto da equipe monta espaços e
  usa os objetos prontos, e não vê botão que não abre (`dados.montador`).
- **Nada na frente da entrada.** A entrada de cada brinquedo e a chegada do
  tobogã ficam livres (1,20 m e 1,50 m), nunca viradas para a parede, com
  caminho a pé desde a porta. O guarda-sapatos fica AO LADO, os pais de frente
  para os pequenos, os bebês longe do pulo: a tabela com o motivo de cada um é
  `RELACOES`, em `acessos.js`. A entrada é lida do desenho: quem muda o arco ou
  a escada confere com a parte `entradas` dos testes.
- **Nada solto e nada parado.** Peça alta se liga à outra (ponte ou túnel),
  todo circuito no alto tem subida e descida, o mar de bolinhas tem borda e
  rede fechadas. Cada peça tem nome próprio, o que faz, como se brinca e o
  mecanismo (`VIDA` em `mundo.js`), e se mexe de verdade (`vida.js`).
- Máquinas: só as do site, com as medidas do cadastro e o nome sempre à vista.
  Sem desenho fiel, vai a ilustrativa, escrito que é ilustrativa.
- As medidas vêm ligadas; há um botão para esconder.
- Letra grande e forte nas folhas e nas telas do cliente.
- As ideias saem em três linhas: Moderno (jeito dos parques da China), Padrão
  da casa e Temático. Nunca três parecidas, nunca aleatórias: cada escolha
  tem um porquê escrito.
- Papéis de parede ricos e no tema do espaço; papel, cor, textura e adesivo
  são editáveis.
- No parque de trampolins, toda cesta é o Swish Arena: o telão com a partida
  rolando e o aro de ferro em cima da cesta que o jogo desenha
  (`telao-swish.js`). As máquinas de basquete são individuais: cada uma como na
  foto dela, sem esse telão.
- A categoria pedida vale nas três ideias; o que o cliente pediu ou desenhou
  entra, e o que não coube é dito.
- Marca, personagem ou arte de outra empresa nunca entra, nem parecida. Das
  imagens de referência aprendemos a ideia, não o desenho.

## Onde fica cada coisa
JavaScript em `sistema_interno/static/interno/arquiteto/`, módulos ES sem
montagem; o começo de cada arquivo diz o que ele faz.
- Contas, sem tela (rodam também no Worker, então nada de `document` no topo):
  `motor.js` (sala, colisão, passagem, projetar), `acessos.js` (as entradas e
  quem fica perto de quem), `espaco.js` (acertar,
  acomodar, sugerir o que cabe), `pensar.js` + `repertorio.js` (as ideias),
  `blocos.js` / `mundo.js` / `parque.js` / `formas.js` / `peles.js`,
  `elementos.js` (tirar, juntar, ligar), `adesivos-lugar.js`. `motor.js` não
  importa `elementos.js`.
- Tela: `arquiteto.js` (o projeto aberto), `palco.js` (câmera, dedos, zoom),
  `cena.js`, `inspetor.js`, `montador.js`, `painel-*.js`, `ideias.js`.
- Desenhos: `desenhos*.js`, `kit-formas.js`, `maquinas3d.js`, `lojas.js`.
- Ambiente: `papeis*.js`, `murais.js`, `piso.js`, `teto.js`, `luz.js`,
  `texturas.js`, `adesivos*.js`.
- Fábrica: `execucao.js` (cálculo e lista de corte), `axono*.js`,
  `pranchas*.js`, `folhas-casa.js`, `montagem.js`, `circuito.js`.
- Pedido e esboço do cliente: `pedido.js`, `esboco.js`, `esboco-foto.js`,
  `desenhista.js` (a IA que desenha o parque), `parque-planta.js` e os
  `painel-*.js` de cada um; no servidor, `arquiteto/ia_parque.py`.
- Cliente: `apresentar.js`, `passeio.js`, `cinema.js`, `cliente.js`,
  `mandar.js` (link e WhatsApp) e `orcar.js` (o orçamento do projeto).
- Blender: `blender.js` (o pacote), `blender/montar_no_blender.py`,
  `programa.js` e o programa de Windows em `ferramentas/arquiteto` (Go).
  Mudou o roteiro em Python ou o Go: rode `ferramentas/arquiteto/montar.sh`
  (há um teste que reprova o `.exe` velho). O programa traz o Blender oficial
  sozinho (`junto.go`): trocar a versão é trocar `versaoDoJunto` e a soma
  `somaDoJunto` da lista oficial, e testar o roteiro nela. Mudou `versao` em
  `main.go`, mude `VERSAO_DO_PROGRAMA` em `programa.js`.
- Servidor: `views_arquiteto.py`, `arquiteto/regras.py` (limpa e valida o
  documento; campo novo que não passa por aqui se perde ao salvar),
  `arquiteto/ia.py`, `arquiteto/repertorio.py`.

## Convenções que quebram fácil
- Giro em graus; a frente (+z) aponta para (sen r, cos r); a sala é centrada
  em 0,0; medidas em metros.
- Objeto que se mexe: grupo com `userData.vida`, feito com `vivo` do
  `kit-formas.js`. A pose é uma conta do tempo; foto e folha saem em
  `INSTANTE`.
- Bloco novo entra em `BLOCOS_DO_MUNDO`, com `VIDA`, desenho 3D, desenho na
  axonometria, material (`materiais.js`), nome no repertório do servidor e no
  montador. Os testes cobram os nomes iguais dos dois lados.
- Mexer numa peça de um brinquedo passa sempre por `mexer.js` (o plano) e
  `partes.js` (os botões): 3D, mapa e montador usam a mesma conta. A escada do
  parque nunca some, e Tirar tira só o que está escolhido (LEIA-ME, seção 211).
- Os quatro simuladores kids são máquinas soltas. Lista nova de máquinas usa
  `maquinasSoltas`, nunca `catalogo.itens` direto.
- `POST` em JSON para algo que sumiu responde 409, não 404.
- Arquivos do projeto ficam no cofre privado e só saem pelas views.

## Como conferir
- `node sistema_interno/tests_js/arquiteto.mjs <parte> <catalogo.json>` e
  `manage.py test sistema_interno.tests_arquiteto
  sistema_interno.tests_arquiteto_js sistema_interno.tests_arquiteto_programa`
  (com `DJANGO_SETTINGS_MODULE=lazer.settings_test`, `--parallel 1`).
- No navegador, 1366 px e 390 px, clicando, e olhando cada imagem. Desenho 3D
  se julga na imagem: de frente, de lado e de cima.
- Projeto de cliente nunca vira teste nem exemplo: use salas inventadas.

## O que o programa não resolve sozinho
O cálculo é uma primeira conta. Estrutura, fundação, partes móveis (motor,
redutor, soprador, proteção) e elétrica precisam de revisão e assinatura do
engenheiro responsável, e as folhas dizem isso. Nunca tire esse aviso.
