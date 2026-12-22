#!/bin/bash
# Lazer & Sport: abre o projeto no Blender (com "fotos" ou "filme" depois do nome, já tira as fotos ou faz o filme).
cd "$(dirname "$0")" || exit 1
BL="$(command -v blender || true)"
[ -z "$BL" ] && [ -x "/Applications/Blender.app/Contents/MacOS/Blender" ] && BL="/Applications/Blender.app/Contents/MacOS/Blender"
if [ -z "$BL" ]; then echo "O Blender não está instalado. Ele é grátis: https://www.blender.org/download/"; exit 1; fi
case "$1" in
  fotos) "$BL" -b --python montar_no_blender.py -- --fotos ;;
  filme) "$BL" -b --python montar_no_blender.py -- --fotos --filme ;;
  *) "$BL" --python montar_no_blender.py ;;
esac
