#!/bin/bash
# Compila o Arquiteto 3D para Windows (ferramentas/arquiteto) e grava
# sistema_interno/arquiteto/programa/Arquiteto-3D.exe, que o painel entrega à equipe.
# Precisa do Go 1.22 ou mais novo; o ícone vem do go-winres (compilado na hora).
#   ./montar.sh          o programa do Windows (o que vai no repositório)
#   ./montar.sh linux    um de Linux, só para testar a ponte aqui
#   ./montar.sh pacote <blender-X-windows-x64.zip> <pasta>
#                        o pacote completo para levar em pen drive: programa + Blender oficial
#                        num .zip só (uns 380 MB; não vai para o repositório)
#   ./montar.sh teste    os testes do programa
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
TELA="$RAIZ/sistema_interno/static/interno/arquiteto"
if [ "${1:-}" = "pacote" ]; then ZIP="$(realpath "$2")"; PASTA="$(realpath "${3:-.}")"; fi
cd "$AQUI"
VERSAO="$(sed -n 's/^\tversao  *= "\([0-9.]*\)".*/\1/p' main.go)"
# o roteiro do Blender é um só: o mesmo do pacote .zip que a tela baixa
cp "$TELA/blender/montar_no_blender.py" montar_no_blender.py
trap 'rm -f "$AQUI/montar_no_blender.py" "$AQUI"/rsrc_windows_*.syso' EXIT
if [ "${1:-}" = "linux" ]; then
  CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o "${2:-$AQUI/arquiteto-linux}" .
  exit 0
fi
if [ "${1:-}" = "teste" ]; then
  go vet . && go test ./... && GOOS=windows go vet .
  exit
fi
SAIDA="$RAIZ/sistema_interno/arquiteto/programa/Arquiteto-3D.exe"
if [ "${1:-}" = "pacote" ]; then
  JUNTO="$(sed -n 's/^\tversaoDoJunto  *= "\([0-9.]*\)".*/\1/p' junto.go)"
  SOMA="${LSARQ_JUNTO_SOMA:-$(sed -n 's/^\tsomaDoJunto  *= "\([0-9a-f]*\)".*/\1/p' junto.go)}"
  echo "$SOMA  $ZIP" | sha256sum -c - # só o Blender oficial entra
  D="$(mktemp -d)"; trap 'rm -rf "$D" "$AQUI/montar_no_blender.py"' EXIT
  mkdir "$D/Arquiteto 3D"
  cp "$SAIDA" "$D/Arquiteto 3D/"; cp "$ZIP" "$D/Arquiteto 3D/blender-$JUNTO-windows-x64.zip"; cp LEIA-ME-DO-PACOTE.txt "$D/Arquiteto 3D/LEIA-ME.txt"
  python3 - "$D" "$PASTA/Arquiteto-3D-completo.zip" <<'PY'
import os, sys, zipfile
with zipfile.ZipFile(sys.argv[2], "w", zipfile.ZIP_STORED) as z:  # o Blender já vem comprimido
    for p, _, l in os.walk(sys.argv[1]):
        for n in sorted(l):
            z.write(os.path.join(p, n), os.path.relpath(os.path.join(p, n), sys.argv[1]))
PY
  ls -l "$PASTA/Arquiteto-3D-completo.zip"
  exit
fi
go run github.com/tc-hib/go-winres@v0.3.3 simply --arch amd64 --manifest gui --icon "$TELA/icone-512.png" \
  --product-name "Arquiteto 3D" --file-description "Arquiteto 3D da Lazer & Sport" --original-filename "Arquiteto-3D.exe" \
  --product-version "$VERSAO.0.0" --file-version "$VERSAO.0.0" --copyright "Lazer & Sport"
mkdir -p "$(dirname "$SAIDA")"
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w -H=windowsgui" -o "$SAIDA" .
echo "$SAIDA: $(wc -c < "$SAIDA") bytes"
