/* A guarda do que não foi salvo (guarda.js), sem tela: node salvar.mjs <parte> (LEIA-ME-V10, seção 205). */
import { criarGuarda, quando, noTempo, diaDaLista, FRASES } from "../static/interno/arquiteto/guarda.js";

const cobre = []; const ok = (c, t) => { cobre.push([!!c, t]); if (!c) console.log("FALHOU: " + t); };
const respira = async (n = 12) => { for (let i = 0; i < n; i++) await Promise.resolve(); };

/** Um servidor, um aparelho e um relógio de mentira. */
function mundo(op = {}) {
  const m = { texto: "a", hora: 1000, noServidor: { texto: "a", edicao: 1 }, pedidos: [], rede: true, some: false, erro: null, aparelho: null, estados: [], filas: [], prende: false, perguntas: 0, cabeNoAparelho: true };
  m.enviar = async (texto, { edicao, versao }) => {
    m.pedidos.push({ texto, edicao, versao }); if (m.prende) await new Promise((r) => { m.solta = r; });
    if (!m.rede) throw Object.assign(new Error("Sem conexão com o servidor."), { rede: true });
    if (m.erro) throw m.erro; if (edicao !== m.noServidor.edicao) throw Object.assign(new Error("mudou"), { status: 409, dados: { conflito: true } });
    m.noServidor = { texto, edicao: edicao + 1 }; if (m.some) throw Object.assign(new Error("Sem conexão com o servidor."), { rede: true }); return { edicao: edicao + 1 };
  };
  let n = 0; m.g = criarGuarda({
    texto: () => m.texto, enviar: m.enviar, edicao: 1, salvoEm: 500, agora: () => m.hora, aoMudar: (e) => m.estados.push(e.k),
    copia: { gravar: async (v) => (m.cabeNoAparelho ? ((m.aparelho = v), true) : false), apagar: async () => { m.aparelho = null; } }, conferir: async (t) => { m.perguntas++; return { igual: t === m.noServidor.texto, edicao: m.noServidor.edicao }; },
    depois: (f, ms) => { m.filas.push({ id: ++n, f, em: m.hora + ms }); return n; }, deixa: (id) => { m.filas = m.filas.filter((x) => x.id !== id); }, ...op,
  });
  m.passa = async (ms) => { const fim = m.hora + ms; for (;;) { const l = m.filas.filter((x) => x.em <= fim).sort((a, b) => a.em - b.em)[0]; if (!l) break; m.hora = l.em; m.filas = m.filas.filter((x) => x !== l); l.f(); await respira(); } m.hora = fim; await respira(); };
  m.mexe = (t) => { m.texto = t; m.g.mudou(); }; return m;
}

const PARTES = {
  async estados() {
    const m = mundo(); ok(m.g.estado().k === "salvo" && m.g.estado().salvoEm === 500 && !m.g.pendente(), "abre salvo, com a hora do servidor");
    m.mexe("b"); ok(m.g.estado().k === "mudou" && m.g.pendente(), "mexeu: alterações não salvas"); m.prende = true; const indo = m.g.guardar({ versao: "manual" }); ok(m.g.estado().k === "salvando" && m.g.pendente(), "enquanto vai, ainda não está salvo");
    m.hora = 9000; await respira(); m.solta(); ok((await indo) === true && m.g.estado().k === "salvo" && m.g.estado().salvoEm === 9000, "salvo, com a hora de agora"); ok(m.estados.join() === "mudou,salvando,salvo", `os três estados, uma vez cada: ${m.estados}`);
    for (let i = 0; i < 300; i++) m.mexe("c" + i); ok(m.estados.filter((k) => k === "mudou").length === 2, "arrastar por muito tempo não redesenha o botão a cada passo");
    m.prende = false; m.erro = Object.assign(new Error("O projeto está grande demais"), { status: 400, dados: { status: "erro" } }); ok((await m.g.guardar()) === false && m.g.estado().k === "erro" && /grande demais/.test(m.g.estado().recado) && m.g.pendente(), "recusado: diz o motivo e continua por salvar");
    m.erro = null; ok(await m.g.guardar(), "e a próxima vai"); ok(m.g.estado().recado === "" && m.noServidor.texto === "c299", "sem o recado velho");
    for (const k of ["salvo", "mudou", "salvando", "semrede", "erro", "conflito"]) ok(FRASES[k]({ salvoEm: 5 }).length > 4, `o estado ${k} tem nome`);
  },
  async sozinho() {
    const m = mundo(); for (const t of ["b", "c", "d"]) { m.mexe(t); await m.passa(1000); } ok(m.pedidos.length === 0, "espera a pessoa parar"); await m.passa(1300); ok(m.pedidos.length === 1 && m.pedidos[0].texto === "d" && m.pedidos[0].versao === undefined, "um pedido só, com a última planta e sem criar versão"); ok(m.g.estado().k === "salvo", "salvou sozinho"); await m.passa(60000); ok(m.pedidos.length === 1, "sem mexer, nada vai");
    ok((await m.g.guardar()) === true && m.pedidos.length === 1, "guardar sem nada novo não gasta um pedido"); await m.g.guardar({ versao: "manual" }); ok(m.pedidos.length === 2 && m.pedidos[1].versao === "manual", "o botão Salvar sempre vai: a versão conta"); await m.g.guardar({ sempre: true }); ok(m.pedidos.length === 3, "quem vai mandar para o cliente pode exigir");
    m.prende = true; m.mexe("e"); const um = m.g.guardar(); await respira(); m.mexe("f"); m.prende = false; m.solta(); await um; ok(m.g.estado().k === "mudou" && m.g.pendente(), "o que mudou enquanto ia ainda falta"); await m.passa(2300); ok(m.noServidor.texto === "f" && m.g.estado().k === "salvo", "e vai na próxima");
    m.prende = true; m.mexe("g"); const dois = m.g.guardar(), tres = m.g.guardar({ versao: "manual" }); await respira(); m.prende = false; m.solta(); await Promise.all([dois, tres]); ok(m.pedidos.slice(-2).map((p) => p.edicao).join() === "6,7", `dois pedidos não se atropelam: ${m.pedidos.slice(-2).map((p) => p.edicao)}`);
  },
  async semrede() {
    const m = mundo(); m.mexe("b"); await m.passa(700); ok(m.aparelho && m.aparelho.texto === "b" && m.aparelho.edicao === 1, "a cópia fica no aparelho antes mesmo de salvar"); await m.passa(1600); ok(m.g.estado().k === "salvo" && m.aparelho === null, "salvou: a cópia sai");
    m.rede = false; m.mexe("c"); await m.passa(2300); ok(m.g.estado().k === "semrede" && m.g.estado().temCopia && m.aparelho.texto === "c" && m.g.pendente(), "sem internet: a cópia continua e a tela sabe"); m.mexe("d"); await m.passa(700); ok(m.aparelho.texto === "d", "a cópia acompanha a tela");
    const antes = m.pedidos.length; m.rede = true; m.g.tentar(); await m.passa(1); ok(m.pedidos.length === antes + 1 && m.noServidor.texto === "d" && m.aparelho === null, "a internet voltou: salva na hora e a cópia sai");
    m.rede = false; m.mexe("e"); await m.passa(2300); m.rede = true; await m.passa(12100); ok(m.noServidor.texto === "e" && m.g.estado().k === "salvo", "tenta de novo sozinho"); await m.passa(60000); ok(m.g.estado().k === "salvo", "e para");
    const n = mundo(); n.cabeNoAparelho = false; n.rede = false; n.mexe("b"); await n.passa(2300); ok(n.g.estado().k === "semrede" && !n.g.estado().temCopia, "o aparelho que não deixa guardar não vira promessa");
  },
  async eco() {
    const m = mundo(); m.some = true; m.mexe("b"); await m.passa(2300); ok(m.noServidor.texto === "b" && m.g.estado().k === "semrede", "chegou no servidor, mas a resposta se perdeu"); m.some = false; m.mexe("c"); await m.passa(3100); ok(m.g.estado().k === "salvo" && m.noServidor.texto === "c" && m.perguntas === 1, `não era outra pessoa: segue salvando (${m.g.estado().k}, ${m.noServidor.texto})`);
    const n = mundo(); n.some = true; n.mexe("b"); await n.passa(2300); n.some = false; n.noServidor = { texto: "de outra pessoa", edicao: 3 }; n.mexe("c"); await n.passa(3100); ok(n.g.estado().k === "conflito" && n.noServidor.texto === "de outra pessoa", "se depois dela alguém salvou, é conflito de verdade");
  },
  async conflito() {
    const m = mundo(); m.noServidor = { texto: "da outra", edicao: 5 }; m.mexe("minha"); await m.passa(2300); ok(m.g.estado().k === "conflito" && m.g.pendente() && m.noServidor.texto === "da outra", "nada passa por cima"); ok(m.perguntas === 0, "sem tentativa perdida, nem pergunta"); ok(m.aparelho && m.aparelho.texto === "minha", "a minha fica no aparelho");
    const n = m.pedidos.length; m.mexe("minha 2"); await m.passa(60000); ok(m.pedidos.length === n && (await m.g.guardar({ versao: "manual" })) === false, "enquanto a pessoa não escolhe, nada vai"); ok(m.aparelho.texto === "minha 2", "e a cópia acompanha"); m.g.resolver(5); ok((await m.g.guardar()) && m.noServidor.texto === "minha 2" && m.g.estado().k === "salvo" && !m.aparelho, "ficou com a minha: salva por cima da nova");
  },
  async sair() {
    const m = mundo(); m.mexe("b"); m.g.pausar(true); await m.passa(60000); ok(m.pedidos.length === 0 && m.g.pendente(), "com a janela de sair aberta, nada se salva sozinho"); m.g.pausar(false); await m.passa(2300); ok(m.noServidor.texto === "b", "continuou aqui: volta a salvar");
    m.mexe("c"); await m.passa(700); await m.g.sairSemSalvar(); ok(!m.g.pendente() && m.aparelho === null, "sair sem salvar: não segura nem deixa cópia"); await m.passa(60000); ok(m.noServidor.texto === "b", "e não salva escondido"); ok((await m.g.guardar()) === true && m.noServidor.texto === "b", "quem guarda antes de trocar de tela não desfaz a escolha");
    const n = mundo(); n.rede = false; n.mexe("b"); await n.passa(2300); await n.g.sairSemSalvar({ comCopia: true }); ok(!n.g.pendente() && n.aparelho.texto === "b", "sair e recuperar depois: a cópia fica"); n.rede = true; n.g.voltou(); await n.passa(2300); ok(n.g.estado().k === "salvo" && n.noServidor.texto === "b", "voltou para a tela pronta: retoma de onde parou");
    const p = mundo(); p.prende = true; p.mexe("b"); const indo = p.g.guardar(); await respira(); ok(p.g.indo() !== null && p.g.pendente(), "já está indo: basta esperar"); p.mexe("c"); ok(p.g.indo() === null, "mas o que mudou depois precisa de resposta"); p.prende = false; p.solta(); await indo;
  },
  async horas() {
    const ref = new Date(2026, 11, 23, 15, 0).getTime(), em = (...a) => new Date(...a).getTime();
    ok(quando(em(2026, 11, 23, 14, 32), ref) === "14:32" && noTempo(em(2026, 11, 23, 14, 32), ref) === "às 14:32", "hoje"); ok(noTempo(em(2026, 11, 22, 23, 59), ref) === "ontem às 23:59", "um minuto antes da meia-noite é ontem"); ok(noTempo(em(2026, 11, 20, 8, 5), ref) === "em 20/12 às 08:05", "outro dia"); ok(noTempo(em(2025, 11, 20, 8, 5), ref) === "em 20/12/2025 às 08:05", "outro ano");
    ok(quando("nada disso") === "" && noTempo(NaN) === "", "sem data, sem frase"); ok(diaDaLista(em(2026, 11, 23, 0, 1), ref) === "Hoje" && diaDaLista(em(2026, 11, 22, 0, 1), ref) === "Ontem" && diaDaLista(em(2026, 10, 2), ref) === "02/11/2026", "os dias da lista");
    const h = new Date(); h.setHours(0, 5, 0, 0); ok(FRASES.salvo({ salvoEm: h.getTime() }) === "Salvo às 00:05", "o botão diz a hora"); ok(/^Salvo em \d\d\/\d\d(\/\d{4})?$/.test(FRASES.salvo({ salvoEm: h.getTime() - 5 * 864e5 })), `de outro dia, só o dia: ${FRASES.salvo({ salvoEm: h.getTime() - 5 * 864e5 })}`); ok(FRASES.salvo({ salvoEm: 0 }) === "Tudo salvo" && FRASES.mudou() === "Alterações não salvas" && FRASES.salvando() === "Salvando…", "as palavras combinadas");
  },
};
const parte = PARTES[process.argv[2]]; if (!parte) { console.log("Partes: " + Object.keys(PARTES).join(", ")); process.exit(2); }
await parte(); const falhas = cobre.filter(([c]) => !c).length; console.log(`${process.argv[2]}: ${cobre.length - falhas} de ${cobre.length}`); process.exit(falhas ? 1 : 0);
