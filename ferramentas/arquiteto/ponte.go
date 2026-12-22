// A PONTE COM O BLENDER: atende só este computador (127.0.0.1) e só a tela do
// Arquiteto 3D (a origem é conferida em todo pedido, e o nome do servidor também).
//
//	GET  /vivo       "arquiteto-3d" (outro .exe aberto; não diz nada do computador)
//	GET  /quem       a versão, o Blender que achou e, se ele está chegando, quanto falta
//	POST /trazer     tenta de novo a vinda do Blender (junto.go)
//	POST /montar     o pacote .zip da tela; ?fotos=1&filme=1&largura=1920&amostras=160
//	GET  /andamento  o que está fazendo, quanto falta, o que já saiu
//	GET  /pronto/x   uma foto ou o filme
//	POST /parar      desiste
//	POST /abrir      abre o projeto no Blender, para mexer à mão
//	POST /pasta      abre a pasta com tudo pronto
//
// Do pacote só saem dois arquivos, os dois de DADOS (projeto.glb e cenas.json). O
// roteiro que o Blender roda é o que está dentro deste programa. Da rede só se executa
// o Blender oficial, conferido pela soma escrita aqui dentro (junto.go).
package main

import (
	"archive/zip"
	"bufio"
	"bytes"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

//go:embed montar_no_blender.py
var roteiro []byte

const maiorPacote = 400 << 20

type andamento struct {
	Estado string   `json:"estado"` // parado, fazendo, pronto, erro
	Texto  string   `json:"texto"`
	Feito  float64  `json:"feito"` // de 0 a 1
	Fotos  []string `json:"fotos"`
	Filme  string   `json:"filme"`
	Nome   string   `json:"nome"`
}

type ponte struct {
	pasta   string
	origens map[string]bool

	mu       sync.Mutex
	a        andamento
	projeto  string // a pasta do último projeto
	cmd      *exec.Cmd
	parou    bool
	acabou   chan struct{}
	ultimo   time.Time
	blender  string
	versaoBl string
	recusado map[string]bool // Blender velho demais, para não perguntar a versão dele toda hora
	junto    *junto
}

func novaPonte(pasta string, origens map[string]bool) *ponte {
	_ = os.MkdirAll(pasta, 0o755)
	p := &ponte{pasta: pasta, origens: origens, a: andamento{Estado: "parado", Fotos: []string{}}, ultimo: time.Now(), recusado: map[string]bool{}, junto: novoJunto(filepath.Join(filepath.Dir(pasta), "blender"))}
	p.limparVelhos()
	return p
}

// origensDe: a tela do sistema (nos dois domínios) e, num teste, o endereço do teste.
func origensDe(endereco string) map[string]bool {
	o := map[string]bool{"https://interno.lazersport.com.br": true, "https://interno.lazersport.com": true}
	if u, err := url.Parse(endereco); err == nil && u.Host != "" {
		o[u.Scheme+"://"+u.Host] = true
	}
	return o
}

func (p *ponte) rotas() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /quem", func(w http.ResponseWriter, r *http.Request) {
		p.acharBlender()
		p.mu.Lock()
		defer p.mu.Unlock()
		responder(w, 200, map[string]any{"programa": "arquiteto-3d", "versao": versao, "blender": p.blender != "", "versao_blender": p.versaoBl, "trazendo": p.junto.como()})
	})
	mux.HandleFunc("POST /trazer", func(w http.ResponseWriter, r *http.Request) {
		responder(w, 200, map[string]any{"ok": p.garantirBlender()})
	})
	mux.HandleFunc("POST /montar", p.montar)
	mux.HandleFunc("GET /andamento", func(w http.ResponseWriter, r *http.Request) {
		p.mu.Lock()
		defer p.mu.Unlock()
		responder(w, 200, p.a)
	})
	mux.HandleFunc("GET /pronto/{nome}", p.pronto)
	mux.HandleFunc("POST /parar", func(w http.ResponseWriter, r *http.Request) { p.parar(); responder(w, 200, map[string]any{"ok": true}) })
	mux.HandleFunc("POST /abrir", p.abrirBlend)
	mux.HandleFunc("POST /pasta", func(w http.ResponseWriter, r *http.Request) {
		if alvo := p.saida(); alvo != "" {
			_ = abrirPasta(alvo)
			responder(w, 200, map[string]any{"ok": true})
			return
		}
		responder(w, 404, map[string]any{"erro": "Ainda não saiu nada."})
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/vivo" {
			io.WriteString(w, "arquiteto-3d")
			return
		}
		// um site qualquer que aponte o nome dele para 127.0.0.1 não passa daqui
		nome := r.Host
		if i := strings.LastIndex(nome, ":"); i >= 0 {
			nome = nome[:i]
		}
		origem := r.Header.Get("Origin")
		if nome != "127.0.0.1" && nome != "localhost" || !p.origens[origem] {
			http.Error(w, "só a tela do Arquiteto 3D fala com este programa", http.StatusForbidden)
			return
		}
		c := w.Header()
		c.Set("Access-Control-Allow-Origin", origem)
		c.Set("Vary", "Origin")
		c.Set("Cache-Control", "no-store")
		c.Set("X-Content-Type-Options", "nosniff")
		if r.Method == http.MethodOptions {
			c.Set("Access-Control-Allow-Methods", "GET, POST")
			c.Set("Access-Control-Allow-Headers", "Content-Type")
			c.Set("Access-Control-Allow-Private-Network", "true")
			c.Set("Access-Control-Max-Age", "600")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		p.mu.Lock()
		p.ultimo = time.Now()
		p.mu.Unlock()
		mux.ServeHTTP(w, r)
	})
}

func responder(w http.ResponseWriter, codigo int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(codigo)
	_ = json.NewEncoder(w).Encode(v)
}

/* ------------------------------------------------ o pacote e o trabalho */
func (p *ponte) montar(w http.ResponseWriter, r *http.Request) {
	erro := func(codigo int, texto string) { responder(w, codigo, map[string]any{"erro": texto}) }
	if p.acharBlender() == "" {
		if v := p.junto.como(); v != nil && v.Estado != "erro" {
			erro(409, "O Blender ainda está chegando. "+v.Texto)
			return
		}
		erro(409, "O Blender não está neste computador.")
		return
	}
	p.mu.Lock()
	ocupado := p.a.Estado == "fazendo"
	p.mu.Unlock()
	if ocupado {
		erro(409, "O Blender já está trabalhando num projeto. Espere acabar ou pare.")
		return
	}
	dados, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maiorPacote))
	if err != nil {
		erro(413, "O pacote não chegou inteiro.")
		return
	}
	pasta := filepath.Join(p.pasta, time.Now().Format("2006-01-02_15-04-05"))
	nome, err := abrirPacote(dados, pasta)
	if err != nil {
		_ = os.RemoveAll(pasta)
		erro(400, err.Error())
		return
	}
	q := r.URL.Query()
	args := []string{"-b", "--factory-startup", "--python", filepath.Join(pasta, "montar_no_blender.py"), "--", "--pasta", pasta, "--largura", inteiro(q.Get("largura"), 640, 3840, 1920), "--amostras", inteiro(q.Get("amostras"), 8, 1024, 160)}
	if q.Get("fotos") == "1" {
		args = append(args, "--fotos")
	}
	if q.Get("filme") == "1" {
		args = append(args, "--filme")
	}
	if v := os.Getenv("LSARQ_QUADROS"); v != "" { // para testar o filme sem esperar
		args = append(args, "--quadros", v)
	}
	if err := p.comecar(pasta, nome, args); err != nil {
		erro(500, err.Error())
		return
	}
	responder(w, 200, map[string]any{"ok": true})
}

func inteiro(v string, de, ate, padrao int) string {
	n, err := strconv.Atoi(v)
	if err != nil {
		n = padrao
	}
	return strconv.Itoa(min(max(n, de), ate))
}

// abrirPacote tira do .zip só o projeto e as câmeras, confere os dois e põe o roteiro daqui ao lado.
func abrirPacote(dados []byte, pasta string) (string, error) {
	z, err := zip.NewReader(bytes.NewReader(dados), int64(len(dados)))
	if err != nil {
		return "", errors.New("o pacote do projeto veio estragado")
	}
	if err := os.MkdirAll(pasta, 0o755); err != nil {
		return "", err
	}
	falta := map[string]bool{"projeto.glb": true, "cenas.json": true}
	var cenas struct {
		Nome string `json:"nome"`
	}
	for _, a := range z.File {
		if !falta[a.Name] {
			continue
		}
		rc, err := a.Open()
		if err != nil {
			return "", errors.New("o pacote do projeto veio estragado")
		}
		b, err := io.ReadAll(io.LimitReader(rc, maiorPacote+1))
		rc.Close()
		if err != nil || len(b) > maiorPacote {
			return "", errors.New("o pacote do projeto veio estragado")
		}
		if a.Name == "projeto.glb" && !bytes.HasPrefix(b, []byte("glTF")) || a.Name == "cenas.json" && json.Unmarshal(b, &cenas) != nil {
			return "", errors.New("o pacote do projeto veio estragado")
		}
		if err := os.WriteFile(filepath.Join(pasta, a.Name), b, 0o644); err != nil {
			return "", err
		}
		delete(falta, a.Name)
	}
	if len(falta) > 0 {
		return "", errors.New("o pacote do projeto veio incompleto")
	}
	return cenas.Nome, os.WriteFile(filepath.Join(pasta, "montar_no_blender.py"), roteiro, 0o644)
}

var (
	linhaDaFoto  = regexp.MustCompile(`^Foto (\d+) de (\d+): (.+)$`)
	linhaPronta  = regexp.MustCompile(`^Pronta: (.+)$`)
	linhaDoFilme = regexp.MustCompile(`^Filmando (\d+) quadros`)
	linhaQuadro  = regexp.MustCompile(`^(?:Fra:|Quadro )(\d+)`)
)

func (p *ponte) comecar(pasta, nome string, args []string) error {
	cmd := exec.Command(p.blender, args...)
	cmd.Dir = pasta
	semJanela(cmd)
	saida, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	cmd.Stderr = cmd.Stdout
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("o Blender não abriu: %w", err)
	}
	filme := strings.Contains(strings.Join(args, " "), "--filme")
	p.mu.Lock()
	p.projeto, p.cmd, p.parou, p.acabou = pasta, cmd, false, make(chan struct{})
	p.a = andamento{Estado: "fazendo", Texto: "O Blender está montando o projeto…", Feito: 0.02, Fotos: []string{}, Nome: nome}
	acabou := p.acabou
	p.mu.Unlock()
	go func() {
		defer close(acabou)
		var fim []string // as últimas linhas, para contar o que houve se der errado
		registro, _ := os.Create(filepath.Join(pasta, "blender.log"))
		quadros := 0
		pesoFotos := 1.0
		if filme {
			pesoFotos = 0.4
		}
		l := bufio.NewScanner(saida)
		l.Buffer(make([]byte, 64<<10), 1<<20)
		for l.Scan() {
			t := strings.TrimSpace(l.Text())
			if registro != nil {
				fmt.Fprintln(registro, t)
			}
			if t != "" {
				if fim = append(fim, t); len(fim) > 30 {
					fim = fim[1:]
				}
			}
			p.mu.Lock()
			if m := linhaDaFoto.FindStringSubmatch(t); m != nil {
				i, _ := strconv.Atoi(m[1])
				n, _ := strconv.Atoi(m[2])
				p.a.Texto, p.a.Feito = fmt.Sprintf("Foto %d de %d: %s", i, n, m[3]), 0.05+0.93*pesoFotos*float64(i-1)/float64(max(n, 1))
			} else if m := linhaPronta.FindStringSubmatch(t); m != nil {
				p.a.Fotos = append(p.a.Fotos, filepath.Base(filepath.FromSlash(m[1])))
			} else if m := linhaDoFilme.FindStringSubmatch(t); m != nil {
				quadros, _ = strconv.Atoi(m[1])
				p.a.Texto, p.a.Feito = "Filmando o passeio…", 0.05+0.93*pesoFotos
			} else if m := linhaQuadro.FindStringSubmatch(t); m != nil && quadros > 0 {
				q, _ := strconv.Atoi(m[1])
				f := min(1, float64(q)/float64(quadros))
				p.a.Texto, p.a.Feito = fmt.Sprintf("Filmando o passeio: %d%%", int(f*100)), 0.05+0.93*(pesoFotos+(1-pesoFotos)*f)
			}
			p.mu.Unlock()
		}
		_, _ = io.Copy(io.Discard, saida)
		err := cmd.Wait()
		if registro != nil {
			registro.Close()
		}
		p.mu.Lock()
		defer p.mu.Unlock()
		p.cmd = nil
		if _, e := os.Stat(filepath.Join(pasta, "pronto", "passeio.mp4")); e == nil && filme {
			p.a.Filme = "passeio.mp4"
		}
		_, semBlend := os.Stat(filepath.Join(pasta, "pronto", "projeto.blend"))
		switch {
		case p.parou:
			p.a.Estado, p.a.Texto = "parado", "Parado."
		// um erro no roteiro não derruba o Blender: o sinal é o que saiu (ou não) na pasta
		case err != nil || semBlend != nil || strings.Contains(strings.Join(fim, "\n"), "Traceback (most recent call last)"):
			p.a.Estado, p.a.Texto = "erro", motivo(fim)
		default:
			p.a.Estado, p.a.Texto, p.a.Feito = "pronto", "Tudo pronto.", 1
		}
	}()
	return nil
}

func motivo(fim []string) string {
	for i := len(fim) - 1; i >= 0; i-- {
		if t := fim[i]; strings.Contains(t, "Error") || strings.Contains(t, "rror:") {
			if len(t) > 240 {
				t = t[:240]
			}
			return "O Blender parou: " + t
		}
	}
	return "O Blender parou no meio. Veja se ele é a versão 4.2 ou mais nova."
}

/* ------------------------------------------------ o que saiu */
func (p *ponte) saida() string {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.projeto == "" {
		return ""
	}
	return filepath.Join(p.projeto, "pronto")
}

func (p *ponte) pronto(w http.ResponseWriter, r *http.Request) {
	nome := r.PathValue("nome")
	p.mu.Lock()
	vale := nome != "" && nome == p.a.Filme // só o que o Blender disse que tirou: nenhum caminho de fora
	for _, f := range p.a.Fotos {
		vale = vale || f == nome
	}
	p.mu.Unlock()
	if !vale {
		http.NotFound(w, r)
		return
	}
	http.ServeFile(w, r, filepath.Join(p.saida(), nome))
}

func (p *ponte) abrirBlend(w http.ResponseWriter, r *http.Request) {
	alvo := filepath.Join(p.saida(), "projeto.blend")
	if _, err := os.Stat(alvo); err != nil || p.acharBlender() == "" {
		responder(w, 404, map[string]any{"erro": "Ainda não tem um projeto montado no Blender."})
		return
	}
	if err := exec.Command(p.blender, alvo).Start(); err != nil {
		responder(w, 500, map[string]any{"erro": "O Blender não abriu: " + err.Error()})
		return
	}
	responder(w, 200, map[string]any{"ok": true})
}

func (p *ponte) parar() {
	p.mu.Lock()
	cmd, acabou := p.cmd, p.acabou
	p.parou = cmd != nil
	p.mu.Unlock()
	if cmd != nil && cmd.Process != nil {
		_ = cmd.Process.Kill()
		select {
		case <-acabou:
		case <-time.After(8 * time.Second):
		}
	}
}

// esperar: a janela fechou, mas o Blender pode estar no meio das fotos.
func (p *ponte) esperar() {
	p.mu.Lock()
	acabou, fazendo := p.acabou, p.a.Estado == "fazendo"
	p.mu.Unlock()
	if fazendo {
		<-acabou
	}
	for p.junto.vindo() { // ou o Blender pode estar chegando: termina, para já estar pronto na próxima vez
		time.Sleep(time.Second)
	}
}

func (p *ponte) esperarSilencio(t time.Duration) {
	for {
		time.Sleep(10 * time.Second)
		p.mu.Lock()
		parado := p.a.Estado != "fazendo" && time.Since(p.ultimo) > t
		p.mu.Unlock()
		if parado {
			return
		}
	}
}

// limparVelhos guarda os 12 projetos mais novos: cada um passa de 100 MB.
func (p *ponte) limparVelhos() {
	l, _ := filepath.Glob(filepath.Join(p.pasta, "20*_*"))
	sort.Strings(l)
	for i := 0; i < len(l)-12; i++ {
		_ = os.RemoveAll(l[i])
	}
}

/* ------------------------------------------------ onde está o Blender */
// garantirBlender: tem? Se não, manda trazer. Diz se tem ou se está vindo.
func (p *ponte) garantirBlender() bool {
	p.mu.Lock()
	p.recusado = map[string]bool{}
	p.mu.Unlock()
	return p.acharBlender() != "" || p.junto.trazer(func() bool { return p.acharBlender() != "" })
}

// acharBlender: o que veio junto e, sem ele, um que a pessoa já tinha instalado.
func (p *ponte) acharBlender() string {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.blender != "" {
		if _, err := os.Stat(p.blender); err == nil {
			return p.blender
		}
		p.blender, p.versaoBl = "", ""
	}
	if fixo := os.Getenv("LSARQ_BLENDER"); fixo != "" {
		p.blender, p.versaoBl = fixo, versaoDe(fixo)
		return fixo
	}
	nome := "blender"
	if runtime.GOOS == "windows" {
		nome = "blender.exe"
	}
	var l []string
	junta := func(partes ...string) {
		g, _ := filepath.Glob(filepath.Join(partes...))
		sort.Slice(g, func(i, j int) bool {
			return numeroDe(filepath.Base(filepath.Dir(g[i]))) > numeroDe(filepath.Base(filepath.Dir(g[j])))
		}) // o mais novo primeiro
		l = append(l, g...)
	}
	junta(p.junto.pasta, "[0-9]*", nome)
	for _, base := range []string{os.Getenv("ProgramFiles"), os.Getenv("ProgramW6432"), os.Getenv("ProgramFiles(x86)")} {
		if runtime.GOOS == "windows" && base != "" {
			junta(base, "Blender Foundation", "Blender*", nome)
			junta(base, "Steam", "steamapps", "common", "Blender", nome)
		}
	}
	if q, err := exec.LookPath("blender"); err == nil {
		l = append(l, q)
	}
	for _, c := range l {
		if p.recusado[c] {
			continue
		}
		if v := versaoDe(c); numeroDe(v) >= versaoMinima {
			p.blender, p.versaoBl = c, v
			return c
		}
		p.recusado[c] = true
	}
	return ""
}

func versaoDe(blender string) string {
	cmd := exec.Command(blender, "--version")
	semJanela(cmd)
	b, err := cmd.Output()
	if err != nil {
		return ""
	}
	return strings.TrimSpace(strings.SplitN(string(b), "\n", 2)[0])
}

var numeros = regexp.MustCompile(`(\d+)\.(\d+)`)

// "Blender 5.3.1" -> 503
func numeroDe(texto string) int {
	m := numeros.FindStringSubmatch(texto)
	if m == nil {
		return 0
	}
	a, _ := strconv.Atoi(m[1])
	b, _ := strconv.Atoi(m[2])
	return a*100 + b
}
