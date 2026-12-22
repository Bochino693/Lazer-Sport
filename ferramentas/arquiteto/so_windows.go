//go:build windows

package main

import (
	"os/exec"
	"syscall"
	"unsafe"
)

// avisar mostra a caixa de mensagem do Windows (o programa não tem console).
func avisar(titulo, texto string) {
	caixa := syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW")
	t, _ := syscall.UTF16PtrFromString(titulo)
	m, _ := syscall.UTF16PtrFromString(texto)
	caixa.Call(0, uintptr(unsafe.Pointer(m)), uintptr(unsafe.Pointer(t)), 0x40) // MB_ICONINFORMATION
}

// semJanela: o Blender trabalha sem abrir a tela preta do console, e com prioridade
// baixa: o computador continua servindo para outra coisa enquanto ele tira as fotos.
func semJanela(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000 | 0x00004000} // CREATE_NO_WINDOW | BELOW_NORMAL
}

// espacoLivre em bytes no disco daquela pasta (0: não deu para saber).
func espacoLivre(pasta string) uint64 {
	p, err := syscall.UTF16PtrFromString(pasta)
	if err != nil {
		return 0
	}
	var meu, total, livre uint64
	syscall.NewLazyDLL("kernel32.dll").NewProc("GetDiskFreeSpaceExW").Call(uintptr(unsafe.Pointer(p)), uintptr(unsafe.Pointer(&meu)), uintptr(unsafe.Pointer(&total)), uintptr(unsafe.Pointer(&livre)))
	return meu
}

func abrirPasta(pasta string) error { return exec.Command("explorer.exe", pasta).Start() }
