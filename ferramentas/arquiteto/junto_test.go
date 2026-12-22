package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func pacote(t *testing.T, arquivos map[string]string) []byte {
	t.Helper()
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	for n, c := range arquivos {
		w, err := z.CreateHeader(&zip.FileHeader{Name: n, Method: zip.Store})
		if err != nil {
			t.Fatal(err)
		}
		w.Write([]byte(c))
	}
	z.Close()
	return b.Bytes()
}

func soma(b []byte) string { s := sha256.Sum256(b); return hex.EncodeToString(s[:]) }

func doTeste(t *testing.T, fonte, s string) *junto {
	t.Setenv("LSARQ_JUNTO_FONTE", fonte)
	t.Setenv("LSARQ_JUNTO_SOMA", s)
	j := novoJunto(filepath.Join(t.TempDir(), "blender"))
	j.aoLado = filepath.Join(t.TempDir(), arquivoDoJunto)
	return j
}

func fim(t *testing.T, j *junto) vinda {
	t.Helper()
	for i := 0; i < 400; i++ {
		if v := j.como(); v != nil && (v.Estado == "pronto" || v.Estado == "erro") {
			return *v
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Fatalf("não terminou: %+v", j.como())
	return vinda{}
}

var bom = map[string]string{"blender-x/blender.exe": "programa", "blender-x/" + "5.3/scripts/a.py": strings.Repeat("abc", 90000), "blender-x/license/GPL.txt": "GPL"}

// a internet cai três vezes no meio e a vinda continua de onde parou
func TestContinuaDeOndeParou(t *testing.T) {
	dados := pacote(t, bom)
	var pedidos, enviados atomic.Int64
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasSuffix(r.URL.Path, "/"+arquivoDoJunto) {
			http.NotFound(w, r)
			return
		}
		de := 0
		fmt.Sscanf(r.Header.Get("Range"), "bytes=%d-", &de)
		w.Header().Set("Content-Length", fmt.Sprint(len(dados)-de))
		if de > 0 {
			w.Header().Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", de, len(dados)-1, len(dados)))
			w.WriteHeader(206)
		}
		ate := len(dados)
		if pedidos.Add(1) <= 3 {
			ate = de + len(dados)/5
		}
		n, _ := w.Write(dados[de:ate])
		enviados.Add(int64(n))
		if ate < len(dados) {
			w.(http.Flusher).Flush()
			panic(http.ErrAbortHandler)
		}
	}))
	defer s.Close()
	j := doTeste(t, s.URL+"/b/", soma(dados))
	if !j.trazer(func() bool { return true }) {
		t.Fatal("não começou")
	}
	if v := fim(t, j); v.Estado != "pronto" || v.Feito != 1 {
		t.Fatalf("%+v", v)
	}
	if enviados.Load() != int64(len(dados)) {
		t.Fatalf("baixou %d de %d: repetiu pedaço", enviados.Load(), len(dados))
	}
	if b, _ := os.ReadFile(filepath.Join(j.pasta, versaoDoJunto, "blender.exe")); string(b) != "programa" {
		t.Fatal("o programa não ficou no lugar")
	}
	if l, _ := os.ReadDir(j.pasta); len(l) != 1 {
		t.Fatalf("sobrou coisa na pasta: %v", l)
	}
}

// arquivo trocado no caminho nunca é aberto
func TestArquivoTrocadoNaoAbre(t *testing.T) {
	certo, trocado := pacote(t, bom), pacote(t, map[string]string{"blender-x/blender.exe": "outro"})
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write(trocado) }))
	defer s.Close()
	j := doTeste(t, s.URL, soma(certo))
	j.trazer(func() bool { return true })
	if v := fim(t, j); v.Estado != "erro" || !strings.Contains(v.Texto, "não é o oficial") {
		t.Fatalf("%+v", v)
	}
	if l, _ := os.ReadDir(j.pasta); len(l) != 0 {
		t.Fatalf("ficou coisa na pasta: %v", l)
	}
}

func TestCaminhoParaForaDaPastaNaoAbre(t *testing.T) {
	dados := pacote(t, map[string]string{"blender-x/blender.exe": "p", "blender-x/../../fora.txt": "x"})
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write(dados) }))
	defer s.Close()
	j := doTeste(t, s.URL, soma(dados))
	j.trazer(func() bool { return true })
	if v := fim(t, j); v.Estado != "erro" {
		t.Fatalf("%+v", v)
	}
	if _, err := os.Stat(filepath.Join(filepath.Dir(j.pasta), "fora.txt")); err == nil {
		t.Fatal("escreveu fora da pasta")
	}
}

func TestSiteQueNaoTemOArquivo(t *testing.T) {
	s := httptest.NewServer(http.NotFoundHandler())
	defer s.Close()
	j := doTeste(t, s.URL, "aa")
	j.esperas = []time.Duration{time.Millisecond}
	j.trazer(func() bool { return true })
	if v := fim(t, j); v.Estado != "erro" || !strings.Contains(v.Texto, "404") {
		t.Fatalf("%+v", v)
	}
}

// a segunda fonte serve quando a primeira nega, e chegar sem abrir é erro
func TestOutraFonteEBlenderQueNaoAbre(t *testing.T) {
	dados := pacote(t, bom)
	nega := httptest.NewServer(http.NotFoundHandler())
	defer nega.Close()
	tem := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write(dados) }))
	defer tem.Close()
	j := doTeste(t, nega.URL+" "+tem.URL, soma(dados))
	j.trazer(func() bool { return false })
	if v := fim(t, j); v.Estado != "erro" || !strings.Contains(v.Texto, "não abre") {
		t.Fatalf("%+v", v)
	}
	j.trazer(func() bool { return true })
	if v := fim(t, j); v.Estado != "pronto" {
		t.Fatalf("%+v", v)
	}
}

// sem a soma oficial escrita no programa, nada é baixado
func TestSemSomaNaoBaixa(t *testing.T) {
	j := doTeste(t, "http://127.0.0.1:1", "")
	if j.trazer(func() bool { return true }) {
		t.Fatal("baixaria sem conferir")
	}
}

func TestVersoes(t *testing.T) {
	for texto, n := range map[string]int{"Blender 5.3.1": 503, "Blender 4.2.0": 402, "Blender 2.93.4": 293, "": 0} {
		if numeroDe(texto) != n {
			t.Fatalf("%q deu %d", texto, numeroDe(texto))
		}
	}
}

// no pacote completo o Blender já está ao lado: nada é baixado; se veio estragado, baixa
func TestPacoteCompletoNaoBaixa(t *testing.T) {
	dados := pacote(t, bom)
	var pedidos atomic.Int64
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { pedidos.Add(1); w.Write(dados) }))
	defer s.Close()
	for _, caso := range []struct {
		aoLado  []byte
		pedidos int64
	}{{dados, 0}, {dados[:len(dados)-9], 1}} {
		pedidos.Store(0)
		j := doTeste(t, s.URL, soma(dados))
		os.WriteFile(j.aoLado, caso.aoLado, 0o644)
		j.trazer(func() bool { return true })
		if v := fim(t, j); v.Estado != "pronto" || pedidos.Load() != caso.pedidos {
			t.Fatalf("%+v, %d pedidos", v, pedidos.Load())
		}
		if _, err := os.Stat(j.aoLado); err != nil {
			t.Fatal("o pacote da pessoa não pode ser apagado")
		}
	}
}
