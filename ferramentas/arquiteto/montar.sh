#!/bin/bash
# Compila o Arquiteto 3D para Windows (ferramentas/arquiteto) e grava
# sistema_interno/arquiteto/programa/Arquiteto-3D.exe, que o painel entrega à equipe.
# Precisa do Go 1.22 ou mais novo; o ícone vem do go-winres (compilado na hora).
#   ./montar.sh          o programa do Windows (o que vai no repositório)
#   ./montar.sh linux    um de Linux, só para testar a ponte aqui
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
TELA="$RAIZ/sistema_interno/static/interno/arquiteto"
cd "$AQUI"
# o roteiro do Blender é um só: o mesmo do pacote .zip que a tela baixa
cp "$TELA/blender/montar_no_blender.py" montar_no_blender.py
trap 'rm -f "$AQUI/montar_no_blender.py" "$AQUI"/rsrc_windows_*.syso' EXIT
if [ "${1:-}" = "linux" ]; then
  CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o "${2:-$AQUI/arquiteto-linux}" .
  exit 0
fi
go run github.com/tc-hib/go-winres@v0.3.3 simply --arch amd64 --manifest gui --icon "$TELA/icone-512.png" \
  --product-name "Arquiteto 3D" --file-description "Arquiteto 3D da Lazer & Sport" --original-filename "Arquiteto-3D.exe" \
  --product-version "1.0.0.0" --file-version "1.0.0.0" --copyright "Lazer & Sport"
SAIDA="$RAIZ/sistema_interno/arquiteto/programa/Arquiteto-3D.exe"
mkdir -p "$(dirname "$SAIDA")"
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w -H=windowsgui" -o "$SAIDA" .
echo "$SAIDA: $(wc -c < "$SAIDA") bytes"
