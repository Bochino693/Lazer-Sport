"""A tela do Gerador Lazer & Sport (Tkinter, vem junto com o Python)."""
from __future__ import annotations

import os
import queue
import subprocess
import threading
import tkinter as tk
import traceback
import webbrowser
from pathlib import Path
from tkinter import filedialog, messagebox, ttk
from tkinter.scrolledtext import ScrolledText

from . import NOME, VERSAO
from .compilar import compilar_template
from .config import Config, Pastas, caminho_problematico, pasta_raiz
from .ferramentas import Ferramentas
from .montar import Montador, Pedido, ler_historico
from .site import ErroSite, Site, versao_ok
from .util import Cancelado, ErroGerador, eh_windows, tamanho_legivel

COR = {
    "fundo": "#0f141c", "cartao": "#18202b", "borda": "#263241", "texto": "#e8edf2",
    "suave": "#8a97a4", "destaque": "#ff6b1a", "ok": "#22c55e", "erro": "#ef4444", "aviso": "#f59e0b",
}
COMBINACOES = [("3.6", "android"), ("3.6", "windows"), ("4.6.1", "android"), ("4.6.1", "windows")]


def _rotulo_plataforma(plataforma):
    return "APK (TV Box Android)" if plataforma == "android" else "EXE (Windows)"


class App(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title(f"{NOME} — {VERSAO}")
        self.geometry("1060x780")
        self.minsize(920, 660)
        self.configure(bg=COR["fundo"])
        self.pastas = Pastas(pasta_raiz()).criar()
        self.conf = Config(self.pastas.config)
        self.site = Site(self.conf["site"], self.conf["token"])
        self.fila = queue.Queue()
        self.cancelar = threading.Event()
        self.ocupado = False
        self.eu = None
        self.jogos = []
        self.ultimo_resultado = None
        self._botoes_acao = []
        self._estilos()
        self._tela()
        self.after(100, self._ler_fila)
        self.after(300, self._inicio)

    # ================================================================ visual
    def _estilos(self):
        st = ttk.Style(self)
        try:
            st.theme_use("clam")
        except tk.TclError:
            pass
        fonte = ("Segoe UI", 10)
        st.configure(".", background=COR["fundo"], foreground=COR["texto"], font=fonte,
                     fieldbackground=COR["cartao"], bordercolor=COR["borda"])
        st.configure("TFrame", background=COR["fundo"])
        st.configure("Cartao.TFrame", background=COR["cartao"])
        st.configure("TLabel", background=COR["fundo"], foreground=COR["texto"])
        st.configure("Cartao.TLabel", background=COR["cartao"])
        st.configure("Suave.TLabel", foreground=COR["suave"])
        st.configure("CartaoSuave.TLabel", background=COR["cartao"], foreground=COR["suave"])
        st.configure("Titulo.TLabel", font=("Segoe UI Semibold", 18))
        st.configure("Sub.TLabel", foreground=COR["suave"], font=("Segoe UI", 10))
        st.configure("Ok.TLabel", background=COR["cartao"], foreground=COR["ok"])
        st.configure("Erro.TLabel", background=COR["cartao"], foreground=COR["erro"])
        st.configure("Aviso.TLabel", background=COR["cartao"], foreground=COR["aviso"])
        st.configure("TLabelframe", background=COR["cartao"], bordercolor=COR["borda"])
        st.configure("TLabelframe.Label", background=COR["cartao"], foreground=COR["suave"])
        st.configure("TRadiobutton", background=COR["cartao"], foreground=COR["texto"])
        st.configure("TCheckbutton", background=COR["cartao"], foreground=COR["texto"])
        st.map("TRadiobutton", background=[("active", COR["cartao"])])
        st.map("TCheckbutton", background=[("active", COR["cartao"])])
        st.configure("TNotebook", background=COR["fundo"], borderwidth=0)
        st.configure("TNotebook.Tab", background=COR["cartao"], foreground=COR["suave"], padding=(16, 8))
        st.map("TNotebook.Tab", background=[("selected", COR["destaque"])], foreground=[("selected", "#0b0d10")])
        st.configure("TButton", background=COR["cartao"], foreground=COR["texto"], padding=(12, 6))
        st.map("TButton", background=[("active", COR["borda"]), ("disabled", COR["fundo"])],
               foreground=[("disabled", COR["suave"])])
        st.configure("Grande.TButton", background=COR["destaque"], foreground="#0b0d10",
                     font=("Segoe UI Semibold", 12), padding=(20, 10))
        st.map("Grande.TButton", background=[("active", "#ff8a45"), ("disabled", COR["borda"])])
        st.configure("TEntry", fieldbackground="#0b1017", foreground=COR["texto"], insertcolor=COR["texto"])
        st.configure("TCombobox", fieldbackground="#0b1017", foreground=COR["texto"], arrowcolor=COR["texto"])
        st.map("TCombobox", fieldbackground=[("readonly", "#0b1017")], foreground=[("readonly", COR["texto"])])
        st.configure("Treeview", background="#0b1017", fieldbackground="#0b1017", foreground=COR["texto"], rowheight=26)
        st.configure("Treeview.Heading", background=COR["cartao"], foreground=COR["suave"])
        st.configure("Horizontal.TProgressbar", background=COR["destaque"], troughcolor=COR["cartao"])
        self.option_add("*TCombobox*Listbox.background", "#0b1017")
        self.option_add("*TCombobox*Listbox.foreground", COR["texto"])

    def _tela(self):
        topo = ttk.Frame(self, padding=(18, 14, 18, 6))
        topo.pack(fill="x")
        caixa = ttk.Frame(topo)
        caixa.pack(side="left")
        ttk.Label(caixa, text="Gerador Lazer & Sport", style="Titulo.TLabel").pack(anchor="w")
        ttk.Label(caixa, text="APK (TV Box) e EXE (Windows) de cada máquina, com serial e criptografia",
                  style="Sub.TLabel").pack(anchor="w")
        lado = ttk.Frame(topo)
        lado.pack(side="right")
        self.lbl_conta = ttk.Label(lado, text="Não conectado", style="Suave.TLabel")
        self.lbl_conta.pack(side="left", padx=(0, 10))
        self.btn_conta = ttk.Button(lado, text="Entrar", command=self._clique_conta)
        self.btn_conta.pack(side="left")

        self.abas = ttk.Notebook(self)
        self.abas.pack(fill="both", expand=True, padx=18, pady=(6, 0))
        self._aba_gerar()
        self._aba_preparar()
        self._aba_historico()

        baixo = ttk.Frame(self, padding=(18, 8, 18, 12))
        baixo.pack(fill="both")
        linha = ttk.Frame(baixo)
        linha.pack(fill="x")
        self.lbl_status = ttk.Label(linha, text="Pronto.", style="Suave.TLabel")
        self.lbl_status.pack(side="left")
        self.btn_cancelar = ttk.Button(linha, text="Cancelar", command=self._clique_cancelar, state="disabled")
        self.btn_cancelar.pack(side="right")
        self.barra = ttk.Progressbar(baixo, mode="determinate", style="Horizontal.TProgressbar")
        self.barra.pack(fill="x", pady=(6, 6))
        self.txt_log = ScrolledText(baixo, height=10, bg="#0b1017", fg="#b9c4cf", insertbackground="#fff",
                                    font=("Consolas", 9), relief="flat", borderwidth=0, wrap="word")
        self.txt_log.pack(fill="both", expand=True)
        self.txt_log.configure(state="disabled")

    def _cartao(self, pai, **kw):
        f = ttk.Frame(pai, style="Cartao.TFrame", padding=16)
        f.pack(fill="x", pady=(10, 0), **kw)
        return f

    # ---------------------------------------------------------------- Gerar
    def _aba_gerar(self):
        aba = ttk.Frame(self.abas, padding=6)
        self.abas.add(aba, text="  Gerar  ")

        c1 = self._cartao(aba)
        c1.columnconfigure(1, weight=1)
        ttk.Label(c1, text="Jogo", style="CartaoSuave.TLabel").grid(row=0, column=0, sticky="w", padx=(0, 12))
        self.cb_jogo = ttk.Combobox(c1, state="readonly", width=50)
        self.cb_jogo.grid(row=0, column=1, sticky="ew")
        self.cb_jogo.bind("<<ComboboxSelected>>", lambda e: self._ao_escolher_jogo())
        ttk.Label(c1, text="Versão", style="CartaoSuave.TLabel").grid(row=1, column=0, sticky="w", padx=(0, 12), pady=(10, 0))
        self.cb_variante = ttk.Combobox(c1, state="readonly", width=50)
        self.cb_variante.grid(row=1, column=1, sticky="ew", pady=(10, 0))
        self.cb_variante.bind("<<ComboboxSelected>>", lambda e: self._ao_escolher_variante())
        self.lbl_variante = ttk.Label(c1, text="", style="CartaoSuave.TLabel")
        self.lbl_variante.grid(row=2, column=1, sticky="w", pady=(6, 0))

        c2 = self._cartao(aba)
        c2.columnconfigure(1, weight=1)
        self.modo = tk.StringVar(value="nova")
        ttk.Radiobutton(c2, text="Máquina NOVA (o site gera o serial e o Nº)", value="nova", variable=self.modo,
                        command=self._ao_mudar_modo).grid(row=0, column=0, columnspan=2, sticky="w")
        ttk.Radiobutton(c2, text="Máquina que JÁ EXISTE (montar de novo pelo serial ou Nº)", value="existe",
                        variable=self.modo, command=self._ao_mudar_modo).grid(row=1, column=0, columnspan=2, sticky="w", pady=(4, 8))
        self.lbl_estab = ttk.Label(c2, text="Estabelecimento", style="CartaoSuave.TLabel")
        self.lbl_estab.grid(row=2, column=0, sticky="w", padx=(0, 12))
        self.ent_estab = ttk.Entry(c2)
        self.ent_estab.grid(row=2, column=1, sticky="ew")
        self.ent_estab.insert(0, self.conf["ultimo_estabelecimento"])
        self.lbl_apelido = ttk.Label(c2, text="Apelido (opcional)", style="CartaoSuave.TLabel")
        self.lbl_apelido.grid(row=3, column=0, sticky="w", padx=(0, 12), pady=(8, 0))
        self.ent_apelido = ttk.Entry(c2)
        self.ent_apelido.grid(row=3, column=1, sticky="ew", pady=(8, 0))
        self.lbl_busca = ttk.Label(c2, text="Serial ou Nº da máquina", style="CartaoSuave.TLabel")
        self.ent_busca = ttk.Entry(c2)

        c3 = self._cartao(aba)
        c3.columnconfigure(1, weight=1)
        self.cripto = tk.BooleanVar(value=True)
        ttk.Checkbutton(c3, text="Criptografar o jogo (recomendado: só abre com o serial e ninguém lê o código)",
                        variable=self.cripto, command=self._atualizar_cripto).grid(row=0, column=0, columnspan=3, sticky="w")
        self.lbl_cripto = ttk.Label(c3, text="", style="CartaoSuave.TLabel")
        self.lbl_cripto.grid(row=1, column=0, columnspan=3, sticky="w", pady=(4, 8))
        ttk.Label(c3, text="Salvar em", style="CartaoSuave.TLabel").grid(row=2, column=0, sticky="w", padx=(0, 12))
        self.ent_saida = ttk.Entry(c3)
        self.ent_saida.grid(row=2, column=1, sticky="ew")
        self.ent_saida.insert(0, str(self.conf.pasta_de_saida()))
        ttk.Button(c3, text="Escolher...", command=self._escolher_saida).grid(row=2, column=2, padx=(8, 0))

        linha = ttk.Frame(aba)
        linha.pack(fill="x", pady=(12, 0))
        self.btn_gerar = ttk.Button(linha, text="GERAR", style="Grande.TButton", command=self._clique_gerar)
        self.btn_gerar.pack(side="left")
        self._botoes_acao.append(self.btn_gerar)
        self.res = ttk.Frame(linha)
        self.res.pack(side="left", fill="x", expand=True, padx=(16, 0))
        self.lbl_res = ttk.Label(self.res, text="", justify="left")
        self.lbl_res.pack(side="left")
        self.btn_abrir_res = ttk.Button(self.res, text="Abrir pasta", command=self._abrir_resultado)
        self.btn_copiar_res = ttk.Button(self.res, text="Copiar serial", command=self._copiar_serial)
        self._ao_mudar_modo()

    def _ao_mudar_modo(self):
        nova = self.modo.get() == "nova"
        for w in (self.lbl_estab, self.ent_estab, self.lbl_apelido, self.ent_apelido):
            if nova:
                w.grid()
            else:
                w.grid_remove()
        if nova:
            self.lbl_busca.grid_remove()
            self.ent_busca.grid_remove()
        else:
            self.lbl_busca.grid(row=2, column=0, sticky="w", padx=(0, 12))
            self.ent_busca.grid(row=2, column=1, sticky="ew")

    # ---------------------------------------------------------------- Preparar
    def _aba_preparar(self):
        aba = ttk.Frame(self.abas, padding=6)
        self.abas.add(aba, text="  Preparar este PC  ")

        c1 = self._cartao(aba)
        ttk.Label(c1, text="1. Para montar (uma vez só, ~1,2 GB)", style="Cartao.TLabel",
                  font=("Segoe UI Semibold", 11)).pack(anchor="w")
        ttk.Label(c1, text="Baixa Java 17, Android SDK e os editores Godot 3.6 e 4.6.1 para a pasta do Gerador "
                           "(não instala nada no Windows e não mexe no Godot que você usa).",
                  style="CartaoSuave.TLabel", wraplength=900).pack(anchor="w", pady=(2, 8))
        self.tree_estado = ttk.Treeview(c1, columns=("situacao",), show="tree headings", height=7)
        self.tree_estado.heading("#0", text="Item")
        self.tree_estado.heading("situacao", text="Situação")
        self.tree_estado.column("#0", width=320)
        self.tree_estado.column("situacao", width=200)
        self.tree_estado.pack(fill="x")
        linha = ttk.Frame(c1, style="Cartao.TFrame")
        linha.pack(fill="x", pady=(8, 0))
        b = ttk.Button(linha, text="Preparar para montar", command=self._clique_preparar)
        b.pack(side="left")
        self._botoes_acao.append(b)
        ttk.Button(linha, text="Abrir pasta do Gerador", command=lambda: self._abrir(self.pastas.raiz)).pack(side="left", padx=8)
        ttk.Button(linha, text="Atualizar", command=self._atualizar_estado).pack(side="left")

        c2 = self._cartao(aba)
        ttk.Label(c2, text="2. Criptografia (compilar uma vez por PC)", style="Cartao.TLabel",
                  font=("Segoe UI Semibold", 11)).pack(anchor="w")
        ttk.Label(c2, text="Compila o motor do Godot com a chave da Lazer & Sport (vem do site, nunca fica no "
                           "código). Cada item leva de 20 min a 1 h e o total precisa de ~15 GB livres. Pode deixar "
                           "rodando e usar o PC. Se a chave do site mudar, compile de novo.",
                  style="CartaoSuave.TLabel", wraplength=900).pack(anchor="w", pady=(2, 8))
        self.marcar = {}
        self.lbl_comb = {}
        grade = ttk.Frame(c2, style="Cartao.TFrame")
        grade.pack(fill="x")
        for i, (motor, plat) in enumerate(COMBINACOES):
            var = tk.BooleanVar(value=True)
            self.marcar[(motor, plat)] = var
            ttk.Checkbutton(grade, text=f"Godot {motor} — {_rotulo_plataforma(plat)}", variable=var).grid(
                row=i, column=0, sticky="w", pady=2)
            lbl = ttk.Label(grade, text="", style="CartaoSuave.TLabel")
            lbl.grid(row=i, column=1, sticky="w", padx=(16, 0))
            self.lbl_comb[(motor, plat)] = lbl
        b = ttk.Button(c2, text="Compilar a criptografia marcada", command=self._clique_compilar)
        b.pack(anchor="w", pady=(10, 0))
        self._botoes_acao.append(b)

    # ---------------------------------------------------------------- Histórico
    def _aba_historico(self):
        aba = ttk.Frame(self.abas, padding=6)
        self.abas.add(aba, text="  Histórico  ")
        colunas = ("data", "numero", "serial", "jogo", "plataforma", "criptografado", "estabelecimento", "arquivo")
        titulos = ("Data", "Nº", "Serial", "Jogo", "Tipo", "Cripto", "Estabelecimento", "Arquivo")
        larguras = (120, 60, 170, 260, 60, 60, 180, 300)
        self.tree_hist = ttk.Treeview(aba, columns=colunas, show="headings")
        for c, t, w in zip(colunas, titulos, larguras):
            self.tree_hist.heading(c, text=t)
            self.tree_hist.column(c, width=w, stretch=(c in ("jogo", "arquivo")))
        self.tree_hist.pack(fill="both", expand=True, pady=(10, 6))
        self.tree_hist.bind("<Double-1>", self._abrir_do_historico)
        linha = ttk.Frame(aba)
        linha.pack(fill="x")
        ttk.Button(linha, text="Atualizar", command=self._atualizar_historico).pack(side="left")
        ttk.Label(linha, text="  Dois cliques abre a pasta do arquivo. O histórico completo (todos os PCs) fica no "
                              "painel do site, em Licenças.", style="Suave.TLabel").pack(side="left")

    # ================================================================ trabalho em segundo plano
    def log(self, texto):
        self.fila.put(("log", str(texto)))

    def progresso(self, etapa, feito=0, total=0):
        self.fila.put(("prog", etapa, feito, total))

    def _ler_fila(self):
        try:
            while True:
                msg = self.fila.get_nowait()
                tipo = msg[0]
                if tipo == "log":
                    self._escrever_log(msg[1])
                elif tipo == "prog":
                    _, etapa, feito, total = msg
                    if total:
                        self.barra.stop()
                        self.barra.configure(mode="determinate", maximum=total, value=feito)
                        extra = f" — {tamanho_legivel(feito)} de {tamanho_legivel(total)}" if total > 10000 else ""
                        self.lbl_status.configure(text=f"{etapa}{extra}")
                    else:
                        self.barra.configure(mode="indeterminate")
                        self.barra.start(12)
                        self.lbl_status.configure(text=etapa)
                elif tipo == "fim":
                    self._terminou(msg[1])
        except queue.Empty:
            pass
        self.after(100, self._ler_fila)

    def _escrever_log(self, texto):
        self.txt_log.configure(state="normal")
        self.txt_log.insert("end", texto + "\n")
        linhas = int(self.txt_log.index("end-1c").split(".")[0])
        if linhas > 4000:
            self.txt_log.delete("1.0", f"{linhas - 3000}.0")
        self.txt_log.see("end")
        self.txt_log.configure(state="disabled")

    def executar(self, titulo, func, ao_terminar=None, ao_falhar=None):
        """Roda `func` numa linha separada (a tela não congela) e avisa no fim."""
        if self.ocupado:
            messagebox.showinfo(NOME, "Espere terminar o que está rodando (ou clique em Cancelar).")
            return
        self.ocupado = True
        self.cancelar.clear()
        for b in self._botoes_acao:
            b.configure(state="disabled")
        self.btn_cancelar.configure(state="normal")
        self.progresso(titulo)
        self.log(f"=== {titulo} ===")

        def _rodar():
            fim = {"ao_terminar": ao_terminar, "ao_falhar": ao_falhar, "resultado": None, "erro": None,
                   "expirou": False}
            try:
                fim["resultado"] = func()
            except Cancelado:
                fim["erro"] = "Cancelado."
            except ErroSite as exc:
                fim["erro"] = str(exc)
                fim["expirou"] = exc.status == 401
            except ErroGerador as exc:
                fim["erro"] = str(exc)
            except Exception as exc:  # erro inesperado: mostra e guarda o detalhe no log
                self.log(traceback.format_exc())
                fim["erro"] = f"Erro inesperado: {exc}"
            self.fila.put(("fim", fim))

        threading.Thread(target=_rodar, daemon=True).start()

    def _terminou(self, fim):
        self.ocupado = False
        for b in self._botoes_acao:
            b.configure(state="normal")
        self.btn_cancelar.configure(state="disabled")
        self.barra.stop()
        self.barra.configure(mode="determinate", value=0)
        erro = fim["erro"]
        if erro:
            self.lbl_status.configure(text="Parou.")
            self.log("✖ " + erro)
            if fim["expirou"]:
                self._esquecer_login()
            if fim["ao_falhar"]:
                fim["ao_falhar"](erro)
            elif erro != "Cancelado.":
                messagebox.showerror(NOME, erro)
            if fim["expirou"]:
                self._janela_login()
        else:
            self.lbl_status.configure(text="Pronto.")
            if fim["ao_terminar"]:
                fim["ao_terminar"](fim["resultado"])
        self._atualizar_estado()

    def _clique_cancelar(self):
        if self.ocupado:
            self.cancelar.set()
            self.log("Cancelando...")

    def _ferramentas(self):
        return Ferramentas(self.pastas, self.conf, log=self.log, progresso=self.progresso, cancelar=self.cancelar)

    # ================================================================ conta (site)
    def _inicio(self):
        problema = caminho_problematico(self.pastas.raiz)
        if problema:
            self.log(f"Aviso: a pasta do Gerador ({self.pastas.raiz}) {problema}. A compilação pode falhar.")
        if not eh_windows():
            self.log("Aviso: este programa foi feito para Windows. Aqui só a parte de conversar com o site funciona.")
        self.log(f"Pasta do Gerador: {self.pastas.raiz}")
        self._atualizar_estado()
        self._atualizar_historico()
        if self.conf["token"]:
            self.executar("Conectando ao site", self._carregar_sessao, self._sessao_carregada,
                          ao_falhar=self._sessao_falhou)
        else:
            self._janela_login()

    def _sessao_falhou(self, erro):
        # login expirado: o _terminou já abre a janela de login; sem internet: só avisa
        if self.site.token:
            messagebox.showwarning(NOME, f"Não consegui falar com o site agora:\n\n{erro}\n\n"
                                         "Confira a internet e clique em Entrar/Sair para tentar de novo.")

    def _esquecer_login(self):
        self.site.token = ""
        self.conf["token"] = ""
        self.conf.salvar()
        self.eu, self.jogos = None, []
        self.lbl_conta.configure(text="Não conectado")
        self.btn_conta.configure(text="Entrar")
        self._preencher_jogos()

    def _carregar_sessao(self):
        eu = self.site.eu()
        jogos = self.site.jogos()
        return eu, jogos

    def _sessao_carregada(self, dados):
        self.eu, self.jogos = dados
        self.lbl_conta.configure(text=f"Conectado: {self.eu.get('nome')} ({self.eu.get('usuario')})")
        self.btn_conta.configure(text="Sair")
        if not versao_ok(self.eu.get("versao_minima_app", "0")):
            if messagebox.askyesno(NOME, "Existe uma versão nova do Gerador e esta não funciona mais com o site. "
                                         "Abrir o link para baixar?"):
                webbrowser.open(self.eu.get("link_app") or self.conf["site"])
        if not self.eu.get("chave_configurada"):
            self.log("Aviso: o site ainda não tem a chave da criptografia (GERADOR_CHAVE_CRIPTO).")
        if not self.eu.get("github_configurado"):
            self.log("Aviso: o site não tem o token do GitHub: só jogos de repositório PÚBLICO vão baixar.")
        self._preencher_jogos()
        self._atualizar_estado()

    def _clique_conta(self):
        if self.site.token:
            if not messagebox.askyesno(NOME, "Sair da conta neste PC?"):
                return
            try:
                self.site.sair()
            except ErroSite:
                pass
            self._esquecer_login()
        else:
            self._janela_login()

    def _janela_login(self):
        aberta = getattr(self, "_jan_login", None)
        if aberta is not None and aberta.winfo_exists():
            aberta.lift()
            return
        jan = tk.Toplevel(self)
        self._jan_login = jan
        jan.title("Entrar — Gerador Lazer & Sport")
        jan.configure(bg=COR["cartao"])
        jan.transient(self)
        jan.resizable(False, False)
        quadro = ttk.Frame(jan, style="Cartao.TFrame", padding=20)
        quadro.pack(fill="both", expand=True)
        ttk.Label(quadro, text="Entre com o seu login do site", style="Cartao.TLabel",
                  font=("Segoe UI Semibold", 12)).grid(row=0, column=0, columnspan=2, sticky="w", pady=(0, 12))
        campos = {}
        for i, (rotulo, chave, oculto, padrao) in enumerate([
            ("Site", "site", False, self.conf["site"]),
            ("Usuário ou e-mail", "usuario", False, self.conf["usuario"]),
            ("Senha", "senha", True, ""),
        ], start=1):
            ttk.Label(quadro, text=rotulo, style="CartaoSuave.TLabel").grid(row=i, column=0, sticky="w", padx=(0, 10), pady=4)
            ent = ttk.Entry(quadro, width=38, show="•" if oculto else "")
            ent.insert(0, padrao)
            ent.grid(row=i, column=1, pady=4)
            campos[chave] = ent
        ttk.Label(quadro, text="Precisa ser o superadministrador ou ter a permissão “Pode usar o Gerador de APK”.",
                  style="CartaoSuave.TLabel", wraplength=380).grid(row=4, column=0, columnspan=2, sticky="w", pady=(8, 0))

        def _ok(_evento=None):
            site_url = campos["site"].get().strip() or self.conf["site"]
            usuario = campos["usuario"].get().strip()
            senha = campos["senha"].get()
            if not usuario or not senha:
                messagebox.showwarning(NOME, "Preencha usuário e senha.", parent=jan)
                return
            jan.destroy()

            def _entrar():
                site = Site(site_url)
                site.entrar(usuario, senha)
                try:
                    eu = site.eu()
                except ErroSite:
                    site.token = ""
                    raise
                return site, eu, site.jogos(), site_url, usuario

            self.executar("Entrando no site", _entrar, self._login_ok)

        ttk.Button(quadro, text="Entrar", style="Grande.TButton", command=_ok).grid(row=5, column=0, columnspan=2, pady=(14, 0))
        jan.bind("<Return>", _ok)
        (campos["usuario"] if not campos["usuario"].get() else campos["senha"]).focus_set()
        try:
            jan.grab_set()  # a janela de trás espera o login
        except tk.TclError:
            pass

    def _login_ok(self, dados):
        site, eu, jogos, site_url, usuario = dados
        self.site = site
        self.conf["site"] = site_url
        self.conf["usuario"] = usuario
        self.conf["token"] = site.token
        self.conf.salvar()
        self._sessao_carregada((eu, jogos))

    # ================================================================ Gerar
    def _preencher_jogos(self):
        self._jogos_com_variante = [j for j in self.jogos if j.get("variantes")]
        self.cb_jogo.configure(values=[j["titulo"] for j in self._jogos_com_variante])
        if not self._jogos_com_variante:
            self.cb_jogo.set("")
            self.cb_variante.configure(values=[])
            self.cb_variante.set("")
            return
        alvo = next((i for i, j in enumerate(self._jogos_com_variante) if j["slug"] == self.conf["ultimo_jogo"]), 0)
        self.cb_jogo.current(alvo)
        self._ao_escolher_jogo()

    def _jogo_atual(self):
        i = self.cb_jogo.current()
        return self._jogos_com_variante[i] if i >= 0 and getattr(self, "_jogos_com_variante", None) else None

    def _variante_atual(self):
        jogo = self._jogo_atual()
        i = self.cb_variante.current()
        return jogo["variantes"][i] if jogo and i >= 0 else None

    def _ao_escolher_jogo(self):
        jogo = self._jogo_atual()
        if not jogo:
            return
        nomes = [f"[{'APK' if v['plataforma'] == 'android' else 'EXE'}]  {v['nome']}" for v in jogo["variantes"]]
        self.cb_variante.configure(values=nomes)
        alvo = next((i for i, v in enumerate(jogo["variantes"]) if v["id"] == self.conf["ultima_variante"]), 0)
        self.cb_variante.current(alvo)
        self._ao_escolher_variante()

    def _ao_escolher_variante(self):
        v = self._variante_atual()
        if not v:
            return
        self.lbl_variante.configure(
            text=f"Godot {v['motor']} · {_rotulo_plataforma(v['plataforma'])} · {v.get('aparelho', '')} · "
                 f"código: {v['repo']} ({v['ref']})")
        self.btn_gerar.configure(text="GERAR APK" if v["plataforma"] == "android" else "GERAR EXE")
        self._atualizar_cripto()

    def _atualizar_cripto(self):
        v = self._variante_atual()
        if not v:
            self.lbl_cripto.configure(text="", style="CartaoSuave.TLabel")
            return
        if not self.cripto.get():
            self.lbl_cripto.configure(text="⚠ Sem criptografia o código do jogo pode ser lido por quem abrir o arquivo.",
                                      style="Aviso.TLabel")
            return
        fer = Ferramentas(self.pastas, self.conf)
        digital_pc = fer.digital_do_template(v["motor"], v["plataforma"])
        digital_site = (self.eu or {}).get("digital_chave", "")
        if not fer.template_compilado(v["motor"], v["plataforma"]).exists():
            self.lbl_cripto.configure(text=f"✖ Falta compilar a criptografia do Godot {v['motor']} — "
                                           f"{_rotulo_plataforma(v['plataforma'])} (aba Preparar este PC).",
                                      style="Erro.TLabel")
        elif digital_site and digital_pc != digital_site:
            self.lbl_cripto.configure(text="✖ A criptografia deste PC é de uma chave antiga: compile de novo.",
                                      style="Erro.TLabel")
        else:
            self.lbl_cripto.configure(text="✔ Criptografia pronta neste PC.", style="Ok.TLabel")

    def _escolher_saida(self):
        pasta = filedialog.askdirectory(initialdir=self.ent_saida.get() or str(Path.home()))
        if pasta:
            self.ent_saida.delete(0, "end")
            self.ent_saida.insert(0, pasta)

    def _clique_gerar(self):
        if not self.site.token or not self.eu:
            self._janela_login()
            return
        jogo, v = self._jogo_atual(), self._variante_atual()
        if not jogo or not v:
            messagebox.showwarning(NOME, "Escolha o jogo e a versão.")
            return
        nova = self.modo.get() == "nova"
        estab = self.ent_estab.get().strip()
        busca = self.ent_busca.get().strip()
        if nova and not estab:
            messagebox.showwarning(NOME, "Digite o nome do estabelecimento.")
            return
        if not nova and not busca:
            messagebox.showwarning(NOME, "Digite o serial ou o Nº da máquina.")
            return
        if not self.cripto.get() and not messagebox.askyesno(
                NOME, "Montar SEM criptografia? O código do jogo fica legível para quem abrir o arquivo. "
                      "Use só em emergência."):
            return
        if nova and not messagebox.askyesno(
                NOME, f"Criar uma máquina NOVA de “{jogo['titulo']}” em “{estab}” e montar o "
                      f"{'APK' if v['plataforma'] == 'android' else 'EXE'}?"):
            return
        self.conf["ultimo_jogo"] = jogo["slug"]
        self.conf["ultima_variante"] = v["id"]
        if nova:
            self.conf["ultimo_estabelecimento"] = estab
        self.conf["pasta_saida"] = self.ent_saida.get().strip()
        self.conf.salvar()
        pedido = Pedido(variante=v, jogo=jogo["slug"], nova=nova, estabelecimento=estab,
                        apelido=self.ent_apelido.get().strip(), busca=busca, criptografar=self.cripto.get(),
                        pasta_saida=Path(self.ent_saida.get().strip()) if self.ent_saida.get().strip() else None)
        self._mostrar_resultado(None)

        def _tarefa():
            montador = Montador(self.site, self._ferramentas(), self.pastas, self.conf,
                                log=self.log, progresso=self.progresso, cancelar=self.cancelar)
            return montador.montar(pedido)

        self.executar(f"Montando {v['nome']}", _tarefa, self._mostrar_resultado)

    def _mostrar_resultado(self, res):
        self.ultimo_resultado = res
        if not res:
            self.lbl_res.configure(text="")
            self.btn_abrir_res.pack_forget()
            self.btn_copiar_res.pack_forget()
            return
        num = f"Nº {int(res.numero):04d}" if res.numero else "sem Nº"
        cadeado = "criptografado" if res.criptografado else "SEM criptografia"
        self.lbl_res.configure(text=f"✔ {num} · {res.serial} · {cadeado}\n{res.arquivo.name}")
        self.btn_abrir_res.pack(side="right")
        self.btn_copiar_res.pack(side="right", padx=8)
        for aviso in res.avisos:
            self.log("⚠ " + aviso)
        self._atualizar_historico()
        messagebox.showinfo(NOME, f"Pronto!\n\n{num} — serial {res.serial}\n{res.arquivo}\n\n"
                                  f"ESCREVA o {num} dentro da máquina.")

    def _abrir_resultado(self):
        if self.ultimo_resultado:
            self._abrir(self.ultimo_resultado.arquivo.parent, selecionar=self.ultimo_resultado.arquivo)

    def _copiar_serial(self):
        if self.ultimo_resultado:
            self.clipboard_clear()
            self.clipboard_append(self.ultimo_resultado.serial)

    # ================================================================ Preparar
    def _atualizar_estado(self):
        fer = Ferramentas(self.pastas, self.conf)
        self.tree_estado.delete(*self.tree_estado.get_children())
        for item, ok in fer.estado().items():
            self.tree_estado.insert("", "end", text=item, values=("✔ pronto" if ok else "— falta",))
        digital_site = (self.eu or {}).get("digital_chave", "")
        for (motor, plat), lbl in self.lbl_comb.items():
            if not fer.template_compilado(motor, plat).exists():
                lbl.configure(text="— falta compilar", style="CartaoSuave.TLabel")
            elif digital_site and fer.digital_do_template(motor, plat) != digital_site:
                lbl.configure(text="✖ chave antiga: compile de novo", style="Erro.TLabel")
            else:
                lbl.configure(text="✔ pronto", style="Ok.TLabel")
        self._atualizar_cripto()

    def _clique_preparar(self):
        if not eh_windows():
            messagebox.showerror(NOME, "Esta parte só funciona no Windows.")
            return
        self.executar("Preparando o PC para montar", lambda: self._ferramentas().preparar_para_montar())

    def _clique_compilar(self):
        if not eh_windows():
            messagebox.showerror(NOME, "Esta parte só funciona no Windows.")
            return
        if not self.site.token or not self.eu:
            self._janela_login()
            return
        escolhidas = [c for c, var in self.marcar.items() if var.get()]
        if not escolhidas:
            messagebox.showwarning(NOME, "Marque pelo menos um item.")
            return
        if not messagebox.askyesno(NOME, f"Compilar {len(escolhidas)} item(ns)? Pode levar de 30 min a algumas "
                                         "horas. O PC precisa ficar ligado e com internet."):
            return

        def _tarefa():
            resp = self.site.chave()
            fer = self._ferramentas()
            fer.preparar_para_montar()
            feitos = []
            for motor, plat in escolhidas:
                self.log(f"### Compilando a criptografia: Godot {motor} — {_rotulo_plataforma(plat)}")
                compilar_template(fer, motor, plat, resp["chave"], resp.get("digital", ""))
                feitos.append(f"Godot {motor} — {_rotulo_plataforma(plat)}")
            return feitos

        def _fim(feitos):
            messagebox.showinfo(NOME, "Criptografia compilada:\n\n" + "\n".join(feitos))

        self.executar("Compilando a criptografia", _tarefa, _fim)

    # ================================================================ Histórico
    def _atualizar_historico(self):
        self.tree_hist.delete(*self.tree_hist.get_children())
        for linha in ler_historico(self.pastas):
            self.tree_hist.insert("", "end", values=tuple(linha.get(c, "") for c in self.tree_hist["columns"]))

    def _abrir_do_historico(self, _evento):
        item = self.tree_hist.focus()
        if not item:
            return
        arquivo = Path(self.tree_hist.item(item, "values")[-1])
        self._abrir(arquivo.parent, selecionar=arquivo)

    # ================================================================ util
    def _abrir(self, pasta: Path, selecionar: Path | None = None):
        try:
            if eh_windows():
                if selecionar and Path(selecionar).exists():
                    subprocess.Popen(["explorer", "/select,", str(selecionar)])
                else:
                    os.startfile(str(pasta))  # noqa: S606 - abre a pasta no Explorer
            else:
                subprocess.Popen(["xdg-open", str(pasta)])
        except OSError as exc:
            messagebox.showerror(NOME, f"Não consegui abrir a pasta: {exc}")


def main():
    if eh_windows():
        try:  # texto nítido em tela com zoom
            import ctypes
            ctypes.windll.shcore.SetProcessDpiAwareness(1)
        except Exception:
            pass
    app = App()
    app.mainloop()
