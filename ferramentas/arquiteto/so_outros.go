//go:build !windows

package main

import (
	"fmt"
	"os"
	"os/exec"
)

func avisar(titulo, texto string) { fmt.Fprintln(os.Stderr, titulo+": "+texto) }

func semJanela(*exec.Cmd) {}

func abrirPasta(pasta string) error { return abrirNoPadrao(pasta) }
