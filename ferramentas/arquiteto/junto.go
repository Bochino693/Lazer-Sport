// O BLENDER QUE VEM JUNTO: quem baixa o Arquiteto 3D não instala mais nada.
//
// Na primeira vez que o programa abre num computador sem Blender (ou com um velho
// demais), ele busca o Blender oficial no site da Blender Foundation, confere o
// arquivo pela soma que está escrita aqui dentro, abre na pasta do programa e pronto:
// não pede senha de administrador nem mexe num Blender que já exista. Enquanto isso a
// tela já funciona; a pessoa projeta e vê quanto falta.
//
// Caiu a internet ou fechou a janela no meio? Continua de onde parou. Para um lugar sem
// internet há o pacote completo (montar.sh pacote): o mesmo .zip oficial vai ao lado do
// programa, e aí nada é baixado.
//
// O Blender é um programa livre (GPL) da Blender Foundation: vai inteiro, sem mudança,
// com as licenças dele na pasta.
package main

import (
	"archive/zip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
)

const (
	versaoDoJunto  = "5.3.1" // a versão com que o roteiro foi testado
	arquivoDoJunto = "blender-" + versaoDoJunto + "-windows-x64.zip"
	somaDoJunto    = "7545c1e6e505297e8ba63d2cd6939daeba6c90c91946a8f6b7ef741e334b8005" // sha256, da lista oficial blender-5.3.1.sha256
	espacoDoJunto  = uint64(2500 << 20)
	versaoMinima   = 402 // 4.2
)

// as fontes oficiais, na ordem; a soma é conferida venha de onde vier
var fontesDoJunto = []string{"https://download.blender.org/release/Blender5.3/"}

type vinda struct {
	Estado  string  `json:"estado"` // trazendo, conferindo, abrindo, esperando, pronto, erro
	Texto   string  `json:"texto"`
	Feito   float64 `json:"feito"` // de 0 a 1, o caminho todo
	Baixado int64   `json:"baixado"`
	Total   int64   `json:"total"`
}

type junto struct {
	mu      sync.Mutex
	v       vinda
	andando bool
	pasta   string // onde moram os Blenders do programa
	aoLado  string // o .zip oficial na mesma pasta do programa (pacote completo), se houver
	fontes  []string
	soma    string
	esperas []time.Duration
}

func novoJunto(pasta string) *junto {
	j := &junto{pasta: pasta, fontes: fontesDoJunto, soma: somaDoJunto, esperas: []time.Duration{3, 8, 20, 45, 60}}
	if eu, err := os.Executable(); err == nil {
		j.aoLado = filepath.Join(filepath.Dir(eu), arquivoDoJunto)
	}
	for i := range j.esperas {
		j.esperas[i] *= time.Second
	}
	if v := os.Getenv("LSARQ_JUNTO_FONTE"); v != "" { // para testar sem baixar o de verdade
		j.fontes, j.soma = strings.Split(v, " "), os.Getenv("LSARQ_JUNTO_SOMA")
		j.esperas = []time.Duration{200 * time.Millisecond}
	}
	return j
}

func (j *junto) diz(f func(v *vinda)) {
	j.mu.Lock()
	f(&j.v)
	j.mu.Unlock()
}

// como está a vinda; nil quando não há nada a contar.
func (j *junto) como() *vinda {
	j.mu.Lock()
	defer j.mu.Unlock()
	if j.v.Estado == "" {
		return nil
	}
	v := j.v
	return &v
}

// vindo: está andando de verdade (sem internet não se segura o programa aberto à toa).
func (j *junto) vindo() bool {
	j.mu.Lock()
	defer j.mu.Unlock()
	return j.andando && j.v.Estado != "esperando"
}

func (j *junto) serve() bool {
	return j.soma != "" && (runtime.GOOS == "windows" || os.Getenv("LSARQ_JUNTO_FONTE") != "")
}

// trazer começa (ou recomeça) a vinda, uma de cada vez. `abre` diz, no fim, se ele abre neste computador.
func (j *junto) trazer(abre func() bool) bool {
	if !j.serve() {
		return false
	}
	j.mu.Lock()
	if j.andando {
		j.mu.Unlock()
		return true
	}
	j.andando = true
	j.v = vinda{Estado: "trazendo", Texto: "Preparando o Blender…", Baixado: j.v.Baixado, Total: j.v.Total}
	j.mu.Unlock()
	go func() {
		err := j.tudo()
		if err == nil && !abre() {
			err = errors.New("o Blender chegou, mas não abre neste computador (ele pede Windows 10 de 64 bits ou mais novo)")
		}
		j.mu.Lock()
		j.andando = false
		if err != nil {
			j.v.Estado, j.v.Texto = "erro", err.Error()
		} else {
			j.v = vinda{Estado: "pronto", Texto: "O Blender chegou.", Feito: 1, Baixado: j.v.Total, Total: j.v.Total}
		}
		j.mu.Unlock()
	}()
	return true
}

func (j *junto) tudo() error {
	if err := os.MkdirAll(j.pasta, 0o755); err != nil {
		return errors.New("não consegui criar a pasta do Blender: " + err.Error())
	}
	// o que sobrou de uma vinda interrompida enquanto abria
	if l, _ := filepath.Glob(filepath.Join(j.pasta, "abrindo-*")); len(l) > 0 {
		for _, p := range l {
			_ = os.RemoveAll(p)
		}
	}
	if livre := espacoLivre(j.pasta); livre > 0 && livre < espacoDoJunto {
		return fmt.Errorf("falta espaço no computador para o Blender: precisa de 2,5 GB livres e tem %.1f GB", float64(livre)/(1<<30))
	}
	if tamanho(j.aoLado) > 0 {
		j.diz(func(v *vinda) {
			v.Estado, v.Texto, v.Feito = "conferindo", "Conferindo o Blender que veio no pacote…", 0.3
		})
		if s, err := somaDe(j.aoLado); err == nil && strings.EqualFold(s, j.soma) && j.abrir(j.aoLado) == nil {
			return nil
		} // estragou na cópia: busca no site, como quem baixou só o programa
	}
	zipado := filepath.Join(j.pasta, "chegando.zip")
	for vez := 0; ; vez++ {
		if err := j.baixar(zipado); err != nil {
			return err
		}
		j.diz(func(v *vinda) { v.Estado, v.Texto, v.Feito = "conferindo", "Conferindo o arquivo…", 0.86 })
		s, err := somaDe(zipado)
		if err != nil {
			return errors.New("não consegui ler o que baixou: " + err.Error())
		}
		if strings.EqualFold(s, j.soma) {
			break
		}
		_ = os.Remove(zipado)
		if vez > 0 {
			return errors.New("o arquivo do Blender não é o oficial, então foi apagado. Tente de novo em outra internet")
		}
	}
	if err := j.abrir(zipado); err != nil {
		return err
	}
	_ = os.Remove(zipado)
	return nil
}

// baixar traz o arquivo inteiro, continuando do que já estava no disco. Queda de
// internet não é erro: espera e tenta de novo enquanto o programa estiver aberto.
func (j *junto) baixar(destino string) error {
	falhas, recusas := 0, 0
	for {
		fonte := strings.TrimSuffix(j.fontes[recusas%len(j.fontes)], "/") + "/" + arquivoDoJunto
		antes := tamanho(destino)
		acabou, recusou, err := j.pedaco(fonte, destino)
		if acabou {
			return nil
		}
		if recusou {
			if recusas++; recusas >= len(j.fontes)*3 {
				return errors.New("o site do Blender não entregou o arquivo (" + err.Error() + "). Tente de novo mais tarde")
			}
		}
		if tamanho(destino) > antes {
			falhas = 0
		}
		espera := j.esperas[min(falhas, len(j.esperas)-1)]
		falhas++
		j.diz(func(v *vinda) {
			v.Estado, v.Texto = "esperando", "A internet caiu. Continuo de onde parei assim que ela voltar."
		})
		time.Sleep(espera)
	}
}

// um pedido: do que falta até o fim. `recusou`: o site respondeu que não tem ou não deixa.
func (j *junto) pedaco(fonte, destino string) (acabou, recusou bool, erro error) {
	tem := tamanho(destino)
	ctx, para := context.WithCancel(context.Background())
	defer para()
	r, err := http.NewRequestWithContext(ctx, http.MethodGet, fonte, nil)
	if err != nil {
		return false, true, err
	}
	r.Header.Set("User-Agent", "arquiteto-3d/"+versao)
	if tem > 0 {
		r.Header.Set("Range", fmt.Sprintf("bytes=%d-", tem))
	}
	vigia := time.AfterFunc(45*time.Second, para) // parado há tempo demais: desiste deste pedido
	defer vigia.Stop()
	resp, err := http.DefaultClient.Do(r)
	if err != nil {
		return false, false, err
	}
	defer resp.Body.Close()
	modo := os.O_CREATE | os.O_WRONLY
	switch resp.StatusCode {
	case http.StatusPartialContent:
		if !strings.HasPrefix(resp.Header.Get("Content-Range"), fmt.Sprintf("bytes %d-", tem)) {
			_ = os.Remove(destino)
			return false, false, errors.New("o site continuou do lugar errado")
		}
		modo |= os.O_APPEND
	case http.StatusOK: // o site não sabe continuar: do começo
		tem = 0
		modo |= os.O_TRUNC
	case http.StatusRequestedRangeNotSatisfiable: // já estava inteiro; a soma é quem diz
		return tem > 0, tem == 0, errors.New("nada a baixar")
	default:
		return false, resp.StatusCode < 500, fmt.Errorf("resposta %d", resp.StatusCode)
	}
	total := tem + resp.ContentLength
	if resp.ContentLength < 0 {
		total = 0
	}
	f, err := os.OpenFile(destino, modo, 0o644)
	if err != nil {
		return false, true, err
	}
	defer f.Close()
	bloco := make([]byte, 256<<10)
	for {
		n, err := resp.Body.Read(bloco)
		if n > 0 {
			vigia.Reset(45 * time.Second)
			if _, e := f.Write(bloco[:n]); e != nil {
				return false, true, errors.New("não consegui gravar no computador: " + e.Error())
			}
			tem += int64(n)
			j.diz(func(v *vinda) {
				v.Estado, v.Baixado, v.Total = "trazendo", tem, total
				if total > 0 {
					q := float64(tem) / float64(total)
					v.Feito, v.Texto = 0.85*q, fmt.Sprintf("Blender chegando: %d%% · %d de %d MB", int(q*100), tem>>20, total>>20)
				} else {
					v.Texto = fmt.Sprintf("Blender chegando: %d MB", tem>>20)
				}
			})
		}
		if err == io.EOF {
			return total == 0 || tem >= total, false, io.ErrUnexpectedEOF
		}
		if err != nil {
			return false, false, err
		}
	}
}

// abrir tira tudo do .zip numa pasta de passagem e só então dá o nome certo: pela
// metade ele nunca é usado.
func (j *junto) abrir(zipado string) error {
	z, err := zip.OpenReader(zipado)
	if err != nil {
		return errors.New("o arquivo do Blender veio estragado")
	}
	defer z.Close()
	passagem := filepath.Join(j.pasta, fmt.Sprintf("abrindo-%d", os.Getpid()))
	defer os.RemoveAll(passagem)
	var todos, feitos uint64
	for _, a := range z.File {
		todos += a.UncompressedSize64
	}
	for _, a := range z.File {
		_, nome, ok := strings.Cut(strings.ReplaceAll(a.Name, `\`, "/"), "/") // a primeira pasta é o nome do pacote
		if !ok || nome == "" {
			continue
		}
		if !filepath.IsLocal(filepath.FromSlash(nome)) {
			return errors.New("o arquivo do Blender tem um caminho estranho; não abri")
		}
		alvo := filepath.Join(passagem, filepath.FromSlash(nome))
		if a.FileInfo().IsDir() {
			if err := os.MkdirAll(alvo, 0o755); err != nil {
				return errors.New("não consegui abrir o Blender: " + err.Error())
			}
			continue
		}
		if err := tirar(a, alvo); err != nil {
			return errors.New("não consegui abrir o Blender: " + err.Error())
		}
		feitos += a.UncompressedSize64
		q := float64(feitos) / float64(max(todos, 1))
		j.diz(func(v *vinda) {
			v.Estado, v.Feito, v.Texto = "abrindo", 0.88+0.12*q, fmt.Sprintf("Deixando o Blender pronto: %d%%", int(q*100))
		})
	}
	if primeiroQueExiste([]string{filepath.Join(passagem, "blender.exe"), filepath.Join(passagem, "blender")}) == "" {
		return errors.New("o arquivo do Blender veio sem o programa dentro")
	}
	destino := filepath.Join(j.pasta, versaoDoJunto)
	_ = os.RemoveAll(destino)
	for i := 0; ; i++ { // o antivírus pode estar olhando os arquivos novos
		if err = os.Rename(passagem, destino); err == nil {
			return nil
		}
		if i >= 20 {
			return errors.New("não consegui terminar de guardar o Blender: " + err.Error())
		}
		time.Sleep(500 * time.Millisecond)
	}
}

func tirar(a *zip.File, alvo string) error {
	if err := os.MkdirAll(filepath.Dir(alvo), 0o755); err != nil {
		return err
	}
	rc, err := a.Open()
	if err != nil {
		return err
	}
	defer rc.Close()
	f, err := os.OpenFile(alvo, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o755)
	if err != nil {
		return err
	}
	if _, err := io.Copy(f, rc); err != nil {
		f.Close()
		return err
	}
	return f.Close()
}

func somaDe(caminho string) (string, error) {
	f, err := os.Open(caminho)
	if err != nil {
		return "", err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return "", err
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

func tamanho(caminho string) int64 {
	if st, err := os.Stat(caminho); err == nil {
		return st.Size()
	}
	return 0
}
