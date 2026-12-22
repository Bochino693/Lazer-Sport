//go:build !windows

package main

import (
	"fmt"
	"os"
	"os/exec"
	"syscall"
)

func avisar(titulo, texto string) { fmt.Fprintln(os.Stderr, titulo+": "+texto) }

func semJanela(*exec.Cmd) {}

func instalar(string) {}

func espacoLivre(pasta string) uint64 {
	var st syscall.Statfs_t
	if syscall.Statfs(pasta, &st) != nil {
		return 0
	}
	return uint64(st.Bavail) * uint64(st.Bsize)
}

func abrirPasta(pasta string) error { return abrirNoPadrao(pasta) }
