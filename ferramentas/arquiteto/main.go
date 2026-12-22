// O ARQUITETO 3D COMO PROGRAMA DE WINDOWS (o .exe que a equipe baixa no painel).
//
// Faz duas coisas:
//  1. Abre o Arquiteto 3D numa janela própria (o Edge ou o Chrome em modo app, com a
//     pasta dele: o login fica guardado), usando a placa de vídeo do computador.
//  2. É a PONTE com o Blender (ponte.go), que vem junto (junto.go): a tela manda o projeto, o
//     programa abre o Blender escondido, tira as fotos realistas e faz o filme, e
//     devolve tudo pronto para a tela guardar no projeto.
//
// O projeto continua no sistema (interno.lazersport.com.br): atualizou o sistema, o
// programa já abre a versão nova. Fechou a janela, o programa termina (se o Blender
// estiver trabalhando ou chegando, espera ele acabar). Na primeira vez pergunta se fica
// na área de trabalho (instalar_windows.go).
//
// Mudou este arquivo ou o montar_no_blender.py? Rode ferramentas/arquiteto/montar.sh.
package main

import (
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

const (
	versao      = "1.1"
	enderecoDoc = "https://interno.lazersport.com.br/arquiteto/"
	portaBase   = 47831 // a tela procura o programa aqui (programa.js) e nas 3 seguintes
)

func main() {
	if err := rodar(); err != nil {
		avisar("Arquiteto 3D", "Não deu para abrir:\n\n"+err.Error())
		os.Exit(1)
	}
}

func rodar() error {
	endereco := enderecoDoc
	if v := os.Getenv("LSARQ_ENDERECO"); v != "" {
		endereco = v
	}
	pasta := filepath.Join(pastaDeDados(), "LazerSportArquiteto")
	if err := os.MkdirAll(pasta, 0o755); err != nil {
		return err
	}
	var ouvinte net.Listener
	porta := 0
	for p := portaBase; p < portaBase+4 && ouvinte == nil; p++ {
		if jaAberto(p) { // já tem um aberto: só mais uma janela
			return abrirJanela(janela(comPrograma(endereco, p), pasta), endereco)
		}
		if l, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", p)); err == nil {
			ouvinte, porta = l, p
		}
	}
	if ouvinte == nil {
		return errors.New("as portas do programa estão ocupadas neste computador; reinicie e tente de novo")
	}
	p := novaPonte(filepath.Join(pasta, "projetos"), origensDe(endereco))
	servidor := &http.Server{Handler: p.rotas(), ReadHeaderTimeout: 10 * time.Second}
	go servidor.Serve(ouvinte)
	defer p.parar()
	go p.garantirBlender()
	if os.Getenv("LSARQ_SEM_JANELA") == "" || os.Getenv("LSARQ_INSTALAR") != "" {
		instalar(pasta)
	}

	if os.Getenv("LSARQ_SEM_JANELA") != "" { // para testar: só a ponte
		fmt.Println("ponte em", ouvinte.Addr())
		select {}
	}
	url := comPrograma(endereco, porta)
	if cmd := janela(url, pasta); cmd != nil {
		if err := cmd.Start(); err == nil {
			_ = cmd.Wait()
			p.esperar()
			return nil
		}
	}
	if err := abrirNoPadrao(url); err != nil {
		return fmt.Errorf("não achei um navegador para abrir %s", endereco)
	}
	p.esperarSilencio(20 * time.Minute) // sem janela própria: fica até a tela parar de chamar
	return nil
}

// comPrograma avisa a tela, pelo endereço, que ela está dentro do programa e em que porta ele atende.
func comPrograma(endereco string, porta int) string {
	junta := "?"
	if strings.Contains(endereco, "?") {
		junta = "&"
	}
	return fmt.Sprintf("%s%sprograma=%d", endereco, junta, porta)
}

func janela(url, pasta string) *exec.Cmd {
	navegador := acharNavegador()
	if navegador == "" {
		return nil
	}
	perfil := filepath.Join(pasta, "janela")
	_ = os.MkdirAll(perfil, 0o755)
	args := []string{
		"--app=" + url, "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "--start-maximized",
		// a placa de vídeo boa do computador (notebook com duas) e nada de cair no desenho por software à toa
		"--ignore-gpu-blocklist", "--force_high_performance_gpu", "--disable-features=Translate,CalculateNativeWinOcclusion",
	}
	if extra := os.Getenv("LSARQ_NAVEGADOR_ARGS"); extra != "" {
		args = append(args, strings.Fields(extra)...)
	}
	return exec.Command(navegador, args...)
}

func abrirJanela(cmd *exec.Cmd, endereco string) error {
	if cmd != nil {
		return cmd.Start()
	}
	return abrirNoPadrao(endereco)
}

func jaAberto(porta int) bool {
	cliente := http.Client{Timeout: 600 * time.Millisecond}
	r, err := cliente.Get(fmt.Sprintf("http://127.0.0.1:%d/vivo", porta))
	if err != nil {
		return false
	}
	defer r.Body.Close()
	corpo, _ := io.ReadAll(io.LimitReader(r.Body, 64))
	return string(corpo) == "arquiteto-3d"
}

func pastaDeDados() string {
	if p := os.Getenv("LSARQ_PASTA"); p != "" {
		return p
	}
	if runtime.GOOS == "windows" {
		if p := os.Getenv("LOCALAPPDATA"); p != "" {
			return p
		}
	}
	if p, err := os.UserCacheDir(); err == nil {
		return p
	}
	return os.TempDir()
}

func acharNavegador() string {
	if p := os.Getenv("LSARQ_NAVEGADOR"); p != "" {
		return p
	}
	var candidatos []string
	if runtime.GOOS == "windows" {
		for _, base := range []string{os.Getenv("ProgramFiles(x86)"), os.Getenv("ProgramFiles"), os.Getenv("LOCALAPPDATA")} {
			if base != "" {
				candidatos = append(candidatos, filepath.Join(base, "Microsoft", "Edge", "Application", "msedge.exe"), filepath.Join(base, "Google", "Chrome", "Application", "chrome.exe"))
			}
		}
	} else {
		for _, nome := range []string{"microsoft-edge", "google-chrome", "chromium", "chromium-browser"} {
			if p, err := exec.LookPath(nome); err == nil {
				candidatos = append(candidatos, p)
			}
		}
	}
	return primeiroQueExiste(candidatos)
}

func primeiroQueExiste(l []string) string {
	for _, c := range l {
		if st, err := os.Stat(c); err == nil && !st.IsDir() {
			return c
		}
	}
	return ""
}

func abrirNoPadrao(alvo string) error {
	switch runtime.GOOS {
	case "windows":
		return exec.Command("rundll32", "url.dll,FileProtocolHandler", alvo).Start()
	case "darwin":
		return exec.Command("open", alvo).Start()
	default:
		return exec.Command("xdg-open", alvo).Start()
	}
}
