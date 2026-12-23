/* ======================================================================
   O QUE JÁ ESTÁ SALVO E O QUE NÃO ESTÁ (LEIA-ME-V10, seção 205). Só a conta,
   sem tela e sem servidor: quem chama diz como mandar, como guardar no
   aparelho e o que fazer quando o estado muda (salvar.js). Roda em Node nos
   testes (tests_js/salvar.mjs).

     const g = criarGuarda({ enviar, texto, copia, conferir, aoMudar });
     g.mudou()                a pessoa mexeu: salva sozinho em 2,2 s
     await g.guardar({ versao }) -> true se ficou salvo
     g.pendente()             há algo que o servidor ainda não tem?
     g.estado()               { k, desde, salvoEm, recado }

   AS REGRAS
   * `texto()` devolve a planta de agora já em texto (a da história do
     editor): nada aqui remonta o documento a cada mexida.
   * Sem internet, tenta de novo sozinho, e a planta fica guardada no aparelho
     até o servidor confirmar.
   * A gravação que ficou sem resposta pode ter chegado. A próxima viria com a
     edição velha e pareceria conflito: `conferir` pergunta antes de incomodar.
   * No conflito nada é salvo até a pessoa escolher com qual das duas ficar.
   ====================================================================== */
const nada = async () => null;

export function criarGuarda({ enviar, texto, edicao = 1, salvoEm = 0, copia = {}, conferir = nada, aoMudar = () => {}, espera = 2200, repete = 12000, folga = 600, agora = () => Date.now(), depois = (f, ms) => setTimeout(f, ms), deixa = (t) => clearTimeout(t) }) {
  const noAparelho = { gravar: nada, apagar: nada, ...copia };
  let sujo = false, desde = 0, andando = null, falha = "", recado = "", conflito = false, saindo = false, parado = false, tSalvar = 0, tCopia = 0, semResposta = "", temCopia = false, mudancas = 0;

  const estado = () => ({ k: conflito ? "conflito" : andando ? "salvando" : !sujo ? "salvo" : falha || "mudou", desde, salvoEm, recado, temCopia });
  let ultimo = ""; const avisa = () => { const e = estado(), t = `${e.k}|${e.salvoEm}|${e.temCopia}`; if (t === ultimo) return; ultimo = t; aoMudar(e); };

  /** A planta de agora vai para o aparelho; devolve se ficou mesmo. */
  async function copiar() { deixa(tCopia); tCopia = 0; if (!sujo && !andando) return temCopia; const n = mudancas, ok = !!(await noAparelho.gravar({ texto: texto(), edicao, em: agora() })); if (n === mudancas && !sujo && !andando) { if (ok) noAparelho.apagar(); return false; } temCopia = ok; avisa(); return ok; }
  const esquecer = () => { deixa(tCopia); tCopia = 0; temCopia = false; noAparelho.apagar(); };
  const agenda = (ms) => { deixa(tSalvar); if (!parado && !conflito && !saindo) tSalvar = depois(() => guardar(), ms); };

  function mudou() {
    if (saindo) saindo = false; // voltou a mexer depois de desistir de sair
    mudancas++; if (!sujo && !andando) desde = salvoEm; sujo = true; avisa(); agenda(falha === "semrede" ? repete / 4 : espera);
    if (!tCopia) tCopia = depois(copiar, folga); // uma cópia por folga, e não uma por mexida
  }

  /** `versao`: "manual" (a pessoa apertou Salvar) ou "antes" (vai voltar para outra); essas, e a que vier com `sempre`, vão mesmo sem nada novo. `op` chega inteiro no `enviar`. */
  async function guardar(op = {}) {
    deixa(tSalvar); if (saindo) return true; if (conflito) return false;
    if (andando) { await andando; return guardar(op); }
    if (!sujo && !op.versao && !op.sempre) return true;
    andando = mandar(op); avisa(); const ok = await andando; andando = null; avisa(); return ok;
  }
  async function mandar(op, deNovo = false) {
    const indo = texto(); sujo = false; recado = "";
    try {
      const r = await enviar(indo, { ...op, edicao }); edicao = r.edicao; semResposta = ""; falha = ""; salvoEm = agora();
      if (!sujo) esquecer(); else { desde = salvoEm; agenda(espera); } // mexeu enquanto ia: o resto vai na próxima
      return true;
    } catch (erro) {
      sujo = true;
      if (erro.dados && erro.dados.conflito) {
        if (semResposta && !deNovo) { const r = await conferir(semResposta).catch(nada); semResposta = ""; if (r && r.igual) { edicao = r.edicao; return mandar(op, true); } }
        conflito = true; deixa(tSalvar);
      } else { falha = erro.rede ? "semrede" : "erro"; if (erro.rede) semResposta = indo; recado = erro.message || ""; agenda(repete); }
      await copiar(); return false;
    }
  }

  return {
    estado, mudou, guardar, copiar, esquecer,
    edicao(n) { if (n) edicao = n; return edicao; },
    /** Só o que já está indo, sem nada novo esperando: basta esperar. */
    indo: () => (andando && !sujo ? andando : null),
    pendente: () => !saindo && (sujo || !!andando || conflito),
    /** Enquanto a janela de sair está aberta, nada se salva por conta própria: "Sair sem salvar" tem que valer. */
    pausar(sim) { parado = sim; if (sim) deixa(tSalvar); else if (sujo) agenda(espera); },
    /** `comCopia`: sai agora e recupera quando abrir de novo neste aparelho. */
    async sairSemSalvar({ comCopia = false } = {}) { if (comCopia) await copiar(); saindo = true; deixa(tSalvar); if (!comCopia) esquecer(); avisa(); },
    /** O navegador trouxe a tela de volta pronta (o voltar do celular). */
    voltou() { saindo = parado = false; ultimo = ""; if (sujo) agenda(espera); avisa(); },
    /** A internet voltou: não espera a próxima tentativa. */
    tentar() { if (sujo && falha && !andando) agenda(0); },
    resolver(nova) { conflito = false; edicao = nova; falha = ""; avisa(); },
  };
}

/* ---------------------------------------------------------------- as palavras das horas */
const dois = (n) => String(n).padStart(2, "0"), diaDe = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** "14:32" se for hoje; "ontem às 14:32"; "22/12 às 14:32"; com o ano se for outro. `ref`: o agora. */
export function quando(em, ref = Date.now()) {
  const d = new Date(em), h = new Date(ref); if (Number.isNaN(d.getTime())) return "";
  const hora = `${dois(d.getHours())}:${dois(d.getMinutes())}`, dias = Math.round((diaDe(h) - diaDe(d)) / 864e5);
  return dias === 0 ? hora : dias === 1 ? `ontem às ${hora}` : `${dois(d.getDate())}/${dois(d.getMonth() + 1)}${d.getFullYear() === h.getFullYear() ? "" : `/${d.getFullYear()}`} às ${hora}`;
}
/** Para uma frase: "às 14:32", "ontem às 14:32", "em 22/12 às 14:32". */
export const noTempo = (em, ref) => { const t = quando(em, ref); return !t ? "" : /^\d\d:/.test(t) ? `às ${t}` : /^\d/.test(t) ? `em ${t}` : t; };
/** O dia de uma lista: "Hoje", "Ontem", "22/12/2026". */
export function diaDaLista(em, ref = Date.now()) { const d = new Date(em), dias = Math.round((diaDe(new Date(ref)) - diaDe(d)) / 864e5); return dias === 0 ? "Hoje" : dias === 1 ? "Ontem" : `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`; }
/** O que o botão diz em cada estado. */
export const FRASES = { salvo: (e) => (e.salvoEm ? `Salvo ${noTempo(e.salvoEm).replace(/^(ontem|em .+) às .*$/, "$1")}` : "Tudo salvo"), mudou: () => "Alterações não salvas", salvando: () => "Salvando…", semrede: () => "Sem internet: não salvo", erro: () => "Não salvou: tente de novo", conflito: () => "Mudou em outro lugar" };
