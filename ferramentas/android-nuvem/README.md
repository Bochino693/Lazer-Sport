# Android na nuvem da Lazer & Sport

APK **nativo** não roda no navegador. Aqui ele roda num **Android de verdade**
(redroid: o Android em contêiner) numa **máquina à parte** do site, e a tela vai
para o navegador por **WebRTC** — que o Safari do iPhone toca. Os toques (vários
dedos), o teclado e o controle de Xbox voltam por um canal de dados.
O site (seção 162 do `LEIA-ME-V10.txt`) cuida da conta, da fila, do tempo, das
fichas e dos presentes; esta pasta é a máquina.

```
navegador ──(1) pede a sessão──> SITE ──(2) API com token──> PONTE ──adb/scrcpy──> Android (redroid)
navegador <─(3) chave curta───── SITE
navegador ──(4) WebRTC (WHEP) com a chave curta──> PONTE   (imagem e som vêm; toques e teclas vão)
```

## O que tem aqui

| Arquivo | O quê |
|---|---|
| `docker-compose.yml` | 2 Android (redroid), a ponte e o Caddy (https) |
| `ponte/app.py` | a API pequena (instalar APK, abrir/encerrar sessão, limpar o app, saúde) e a imagem por WebRTC |
| `ponte/Dockerfile` | Python + adb + aapt + scrcpy-server |
| `Caddyfile` | o https (certificado automático) na frente da ponte |
| `.env.exemplo` | o modelo do `.env` (o `.env` NÃO vai para o repositório) |

Nenhum segredo nesta pasta. O token fica no `.env` da máquina e, no site, na
variável de ambiente `ANDROID_NUVEM_TOKEN` do Render — o mesmo valor nos dois.

## Licenças (confira as versões que você usar)

- redroid — Apache-2.0 (https://github.com/remote-android/redroid-doc)
- Android (AOSP) — Apache-2.0. **Sem Google Play Services** (é de código fechado, não vem).
- scrcpy / scrcpy-server — Apache-2.0 (https://github.com/Genymobile/scrcpy)
- aiortc — BSD-3; aiohttp — Apache-2.0; PyAV — BSD-3 (o FFmpeg embutido nas rodas do PyAV é LGPL)
- Caddy — Apache-2.0

Tudo permite uso comercial. Os **jogos** são outra conversa: só publique APK com
direito de distribuir (a declaração da seção 155 do LEIA-ME).

## Requisitos da máquina

- Linux **x86_64** (ou arm64, com a imagem arm64 do redroid), Ubuntu 22.04/24.04.
- O **binder** do kernel (o redroid é contêiner, não máquina virtual: não precisa
  de KVM, precisa do binder):
  ```
  sudo apt install linux-modules-extra-$(uname -r)
  sudo modprobe binder_linux devices="binder,hwbinder,vndbinder"
  echo 'binder_linux' | sudo tee /etc/modules-load.d/redroid.conf
  echo 'options binder_linux devices="binder,hwbinder,vndbinder"' | sudo tee /etc/modprobe.d/redroid.conf
  ```
  Alguns provedores usam kernel próprio sem o módulo: confira antes de contratar
  (`modinfo binder_linux`).
- Docker com o Compose.
- Um domínio (ex.: `android.seudominio.com.br`) apontando para a máquina.
- Por **sessão ao mesmo tempo** (jogo 2D/3D leve, 720p a 30 qps, sem placa de
  vídeo): perto de **2 vCPU e 3 GB de RAM**, e **2 a 4 Mbit/s** de saída
  (~1 a 2 GB por hora de jogo). Com placa de vídeo, mais sessões por máquina.

## Custo aproximado (faixas, não preço exato — confira na página do provedor)

- Servidor virtual de 4 vCPU / 8 GB (≈ 2 sessões ao mesmo tempo): em provedores
  econômicos (Hetzner, Contabo, OVH) costuma ficar na faixa de **US$ 10 a 40 por
  mês**; nos grandes (AWS, Google Cloud, Azure), **US$ 100 a 250 por mês** com o
  tráfego. Servidor dedicado com 8+ núcleos (6 a 8 sessões): **US$ 50 a 150 por mês**
  nos econômicos.
- Por sessão simultânea, a ordem de grandeza: **US$ 5 a 20 por mês** nos
  econômicos, **US$ 40 a 120** nos grandes (o tráfego de saída pesa nos grandes).
- TURN (para quem está em rede que barra UDP): um servidor coturn pequeno, ou um
  serviço pago por GB.
Onde conferir: as páginas de preço de cada provedor (servidor + tráfego de saída).

## Instalação

```
git clone <o repositório> && cd Lazer-Sport/ferramentas/android-nuvem
cp .env.exemplo .env      # preencha: o token, o domínio, o endereço público, os IPs do site
docker compose up -d --build
docker compose logs -f ponte
```
Firewall da máquina (ex.: `ufw`):
```
sudo ufw default deny incoming
sudo ufw allow 22/tcp            # o seu acesso
sudo ufw allow 80,443/tcp        # o Caddy (https)
sudo ufw allow 10000:60000/udp   # o WebRTC (mídia)
sudo ufw enable
```
As portas do adb (5555, 5556) ficam só em `127.0.0.1` — nunca abra para fora.

## Ligar no painel do site

1. No Render (o site): variável de ambiente `ANDROID_NUVEM_TOKEN` = o mesmo valor
   do `.env`; reinicie o site.
2. Painel > Gestão > Anúncios e presentes > **Serviço Android**: o endereço
   (`https://android.seudominio.com.br`), sessões ao mesmo tempo (o número de
   Android do compose), minutos por sessão, **Testar conexão**, ligar e salvar.
3. Administração > Lazer & Sport Games > Jogos: envie o APK nativo. Com o serviço
   ligado ele é instalado nos Android e o jogo abre no portal pelo Android na
   nuvem (com o serviço desligado, o APK nativo continua recusado).
4. Particular por padrão; para publicar, a declaração (seção 155).

## Segurança

- **Só o site fala com a API**: token forte (48+ caracteres) e, de preferência,
  `SITE_IPS` com os IPs de saída do Render. A API recusa o resto (401/403).
- **O navegador nunca fala com a ponte sem o site**: a imagem pede a **chave
  curta** que o site assina (HMAC, 2 minutos para conectar) para aquela sessão.
- **TLS** pelo Caddy (https). O WebRTC já vai cifrado (DTLS-SRTP).
- **Nada pessoal vai para cá**: o site manda um número da conta (um hash), não o nome.
- Entre um jogador e outro, a ponte fecha o app e faz `pm clear` (zera os dados).
- Atualize as imagens (redroid, Caddy, a ponte) com frequência.

## Limites (o que esperar)

- **Latência**: 60 a 150 ms do toque à tela numa boa conexão, mais em 4G ruim
  ou longe da máquina (escolha um provedor no Brasil, se puder). Jogo de reflexo
  fino (ritmo, luta) sente.
- **Google Play Services não vem**: jogos que exigem login do Google, compras
  dentro do app, anúncios do Google ou o Play Games podem não abrir.
- Jogos com proteção contra emulador/root podem recusar o redroid.
- Sem placa de vídeo, jogos 3D pesados ficam lentos.
- Áudio: o som do Android vai por WebRTC (PCM do scrcpy -> Opus).
- iPhone: o Safari toca WebRTC; o som só depois de um toque (o botão de som), e
  a "tela inteira" é por CSS (o iPhone não deixa a página pedir tela cheia).

## O que NÃO foi testado (seja exigente com isto)

Nada aqui rodou com um Android de verdade: a máquina do desenvolvimento não tinha
o binder, nem placa de vídeo. O `docker compose config` valida o arquivo; o lado
do SITE foi testado com um **serviço simulado** (uma API falsa e um vídeo de teste
no lugar da imagem). Antes de ligar: suba numa máquina, instale um APK livre,
abra no PC, no Android e no iPhone, e meça a latência.
