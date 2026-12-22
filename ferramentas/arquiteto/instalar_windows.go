//go:build windows

package main

import (
	"io"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"unsafe"
)

// instalar deixa o programa no computador: uma cópia na pasta dele e os atalhos na área
// de trabalho e no menu Iniciar. Pergunta uma vez só; se já está instalado, um .exe
// mais novo aberto da pasta Downloads troca a cópia velha sem perguntar.
func instalar(pasta string) {
	eu, err := os.Executable()
	if err != nil {
		return
	}
	casa, marca := filepath.Join(pasta, "Arquiteto-3D.exe"), filepath.Join(pasta, "instalado.txt")
	if strings.EqualFold(eu, casa) {
		return
	}
	antes, err := os.ReadFile(marca)
	if err == nil {
		if v := strings.TrimSpace(string(antes)); v != "nao" && numeroDe(versao) >= numeroDe(v) && copiar(eu, casa) == nil {
			_ = os.WriteFile(marca, []byte(versao), 0o644)
		}
		return
	}
	if os.Getenv("LSARQ_INSTALAR") == "" && !perguntar("Arquiteto 3D", "Quer deixar o Arquiteto 3D na área de trabalho e no menu Iniciar?\n\nO Blender, que tira as fotos realistas, vem junto e se prepara sozinho na primeira vez.") {
		_ = os.WriteFile(marca, []byte("nao"), 0o644)
		return
	}
	if copiar(eu, casa) != nil {
		return
	}
	for _, onde := range []uintptr{0x10, 0x02} { // área de trabalho, menu Iniciar
		if p := pastaDoWindows(onde); p != "" {
			_ = atalho(filepath.Join(p, "Arquiteto 3D.lnk"), casa, pasta, "Arquiteto 3D da Lazer & Sport")
		}
	}
	_ = os.WriteFile(marca, []byte(versao), 0o644)
}

func copiar(de, para string) error {
	o, err := os.Open(de)
	if err != nil {
		return err
	}
	defer o.Close()
	novo := para + ".novo"
	d, err := os.Create(novo)
	if err != nil {
		return err
	}
	if _, err = io.Copy(d, o); err != nil {
		d.Close()
		return err
	}
	if err = d.Close(); err != nil {
		return err
	}
	return os.Rename(novo, para)
}

func perguntar(titulo, texto string) bool {
	t, _ := syscall.UTF16PtrFromString(titulo)
	m, _ := syscall.UTF16PtrFromString(texto)
	r, _, _ := syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(m)), uintptr(unsafe.Pointer(t)), 0x24) // MB_YESNO | MB_ICONQUESTION
	return r == 6                                                                                                                            // IDYES
}

func pastaDoWindows(qual uintptr) string {
	var b [260]uint16
	if r, _, _ := syscall.NewLazyDLL("shell32.dll").NewProc("SHGetFolderPathW").Call(0, qual, 0, 0, uintptr(unsafe.Pointer(&b[0]))); r != 0 {
		return ""
	}
	return syscall.UTF16ToString(b[:])
}

// um objeto COM: o primeiro campo aponta para a tabela de funções dele
type objetoCOM struct{ tabela *[32]uintptr }

func (o *objetoCOM) chamar(qual int, args ...uintptr) uintptr {
	r, _, _ := syscall.SyscallN(o.tabela[qual], append([]uintptr{uintptr(unsafe.Pointer(o))}, args...)...)
	return r
}

// atalho cria um .lnk pelo próprio Windows (IShellLinkW e IPersistFile).
func atalho(onde, alvo, pasta, descricao string) error {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	ole := syscall.NewLazyDLL("ole32.dll")
	ole.NewProc("CoInitializeEx").Call(0, 2)
	defer ole.NewProc("CoUninitialize").Call()
	classe := syscall.GUID{Data1: 0x00021401, Data4: [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	link := syscall.GUID{Data1: 0x000214F9, Data4: [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	arquivo := syscall.GUID{Data1: 0x0000010B, Data4: [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	var l, f *objetoCOM
	if r, _, _ := ole.NewProc("CoCreateInstance").Call(uintptr(unsafe.Pointer(&classe)), 0, 1, uintptr(unsafe.Pointer(&link)), uintptr(unsafe.Pointer(&l))); r != 0 || l == nil {
		return syscall.Errno(r)
	}
	defer l.chamar(2)
	for qual, texto := range map[int]string{20: alvo, 9: pasta, 7: descricao} { // SetPath, SetWorkingDirectory, SetDescription
		p, err := syscall.UTF16PtrFromString(texto)
		if err != nil {
			return err
		}
		if r := l.chamar(qual, uintptr(unsafe.Pointer(p))); int32(r) < 0 {
			return syscall.Errno(r)
		}
	}
	if r := l.chamar(0, uintptr(unsafe.Pointer(&arquivo)), uintptr(unsafe.Pointer(&f))); int32(r) < 0 || f == nil {
		return syscall.Errno(r)
	}
	defer f.chamar(2)
	p, err := syscall.UTF16PtrFromString(onde)
	if err != nil {
		return err
	}
	if r := f.chamar(6, uintptr(unsafe.Pointer(p)), 1); int32(r) < 0 { // Save
		return syscall.Errno(r)
	}
	return nil
}
