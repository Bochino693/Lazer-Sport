/* O campo de cliente, estado e cidade do projeto 3D e a busca do painel por baixo dele, no DOM (LEIA-ME-V10, seção 202).
   uso: node campo_cliente.mjs <parte>
     cliente    achar, diferenciar dois de mesmo nome, usar sem cadastro, soltar, cadastrar na hora, nome com HTML
     lugar      estado pela sigla e pelo nome, estado que não existe, cidade com e sem estado, endereço, o lugar do cadastro
     teclado    setas, Enter, Tab e Esc; o que o leitor de tela lê
     deantes    quem já usava a busca (orçamento, estoque, O.S.) continua como era, e o texto não some mais no meio da digitação */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const { JSDOM } = createRequire(import.meta.url)("jsdom"), D = new URL("../static/interno/", import.meta.url);
const dom = new JSDOM('<!doctype html><body><input id="outro"></body>', { url: "http://interno.testserver/", runScripts: "outside-only", pretendToBeVisual: true }), w = dom.window;
w.eval(readFileSync(new URL("ls-busca.js", D), "utf8")); globalThis.window = w; globalThis.document = w.document; globalThis.FormData = w.FormData; globalThis.Blob = w.Blob;
let mal = 0, feitas = 0; const ok = (c, t) => { feitas++; if (!c) { mal++; console.log("FALHOU", t); } }, espera = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------- o servidor de mentira */
const CADASTRO = [
  { valor: "7", rotulo: "Buffet Alegria", cidade: "Campinas", uf: "SP", telefone: "(19) 90000-0001", documento: "", estabelecimento: "" },
  { valor: "9", rotulo: "Buffet Alegria", cidade: "Porto Alegre", uf: "RS", telefone: "", documento: "11222333000181", estabelecimento: "" },
  { valor: "12", rotulo: "Colégio Girassol", cidade: "", uf: "", telefone: "", documento: "529.982.247-25", estabelecimento: "" },
  { valor: "15", rotulo: '<img src=x onerror="window.furou=1">', cidade: "", uf: "", telefone: "", documento: "", estabelecimento: "" },
];
const CIDADES = { SP: ["Campinas", "Embu-Guaçu", "Ribeirão Bonito", "Ribeirão Preto", "Santa Bárbara d'Oeste", "São Paulo"], RS: ["Gramado", "Porto Alegre"], BA: ["Salvador"] };
const chamadas = [], mandados = []; let demora = 0, resposta = null;
const limpo = (t) => w.LSBusca.semAcento(t);
globalThis.fetch = async (url, op = {}) => {
  chamadas.push(url); if (demora) await espera(demora); const u = new URL(url, "http://interno.testserver"), q = limpo(u.searchParams.get("q"));
  const dar = (j, okk = true) => ({ ok: okk, status: okk ? 200 : 400, json: async () => j });
  if (op.method === "POST") { mandados.push(Object.fromEntries(op.body)); return resposta ? dar(resposta, false) : dar({ status: "sucesso", msg: "Cliente salvo.", cliente: { valor: "99", rotulo: op.body.get("nome_cliente"), cidade: "", uf: "", telefone: op.body.get("telefone"), documento: "", estabelecimento: "" } }); }
  if (u.pathname === "/cidades") return dar({ status: "sucesso", cidades: u.searchParams.get("uf") ? CIDADES[u.searchParams.get("uf")].map((n) => [n, u.searchParams.get("uf")]) : Object.entries(CIDADES).flatMap(([s, l]) => l.filter((n) => limpo(n).includes(q)).map((n) => [n, s])) });
  return dar({ status: "sucesso", opcoes: CADASTRO.filter((c) => !q || limpo([c.rotulo, c.cidade, c.uf, c.telefone].join(" ")).includes(q)) });
};
const { camposDoCliente, emOrdem, documentoCurto } = await import(new URL("arquiteto/campo-cliente.js", D));
const DADOS = { clientes: "/clientes", cidades: "/cidades", cadastrar: "/cadastrar", ligado: null, tipos: [["residencial", "Residencial"], ["comercial", "Comercial"]], estados: [["AC", "Acre"], ["AM", "Amazonas"], ["BA", "Bahia"], ["MA", "Maranhão"], ["MT", "Mato Grosso"], ["PA", "Pará"], ["PB", "Paraíba"], ["RN", "Rio Grande do Norte"], ["RS", "Rio Grande do Sul"], ["SP", "São Paulo"]] };

/* ------------------------------------------------- a pessoa */
const novo = (valor = {}, dados = {}) => { const c = camposDoCliente({ dados: { ...DADOS, ...dados }, csrf: "x", valor }); w.document.body.append(c.raiz); return c; };
const entrada = (c, campo) => c.raiz.querySelector(`.aqc-campo--${campo} .ls-busca-entrada`), aberta = () => w.document.querySelector(".ls-busca-painel:not([hidden])"), linhas = () => [...(aberta() ? aberta().querySelectorAll(".ls-busca-item") : [])];
const digitar = async (e, t, ms = 260) => { e.focus(); e.value = t; e.dispatchEvent(new w.Event("input", { bubbles: true })); await espera(ms); };
const tecla = (e, key) => e.dispatchEvent(new w.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
const tocar = (e) => e.dispatchEvent(new w.MouseEvent("click", { bubbles: true })), acha = (raiz, texto) => [...raiz.querySelectorAll("button")].find((b) => b.textContent.includes(texto));
const selo = (c) => c.raiz.querySelector(".aqc-selo"), fora = () => tocar(w.document.body);

const PARTES = {
  async cliente() {
    let c = novo(), e = entrada(c, "cliente"); ok(selo(c).hidden, "sem cliente não há selo");
    await digitar(e, "alegria"); ok(e.value === "alegria", `a resposta apagou o que a pessoa digitou: "${e.value}"`);
    ok(linhas().length === 3, `vieram ${linhas().length} linhas: as duas de mesmo nome e a de usar sem cadastro`);
    ok(linhas()[0].textContent.includes("Campinas - SP") && linhas()[1].textContent.includes("Porto Alegre - RS"), "os dois de mesmo nome não se diferenciam pela cidade"); ok(linhas()[1].textContent.includes("CNPJ 11.222.333"), "sem telefone, falta o pedaço do documento");
    tocar(linhas()[1]); let v = c.valores(); ok(v.cliente_id === "9" && v.cliente === "Buffet Alegria" && v.uf === "RS" && v.local === "Porto Alegre", `ligou errado: ${JSON.stringify(v)}`); ok(selo(c).textContent.includes("Ligado ao cadastro"), "o selo não diz que está ligado");
    tocar(acha(selo(c), "Soltar")); v = c.valores(); ok(v.cliente_id === "" && v.cliente === "Buffet Alegria" && v.cliente_solto === 1 && selo(c).textContent.includes("Sem cadastro"), `soltar não soltou: ${JSON.stringify(v)}`); c.destruir();
    // o nome inteiro de dois cadastros nunca escolhe um deles sozinho; o de um só liga
    c = novo(); e = entrada(c, "cliente"); await digitar(e, "Buffet Alegria"); fora(); v = c.valores(); ok(v.cliente_id === "" && v.cliente_solto === 0, `dois de mesmo nome e um foi escolhido sozinho: ${v.cliente_id}`);
    await digitar(e, "colegio girassol"); fora(); ok(c.valores().cliente_id === "12", "o nome sem acento de um cadastro só não ligou"); ok(selo(c).textContent.includes("CPF final 247-25") && !selo(c).textContent.includes("529"), "o CPF não pode aparecer inteiro"); c.destruir();
    // saiu do campo antes de o servidor responder
    demora = 120; c = novo(); e = entrada(c, "cliente"); await digitar(e, "Colégio Girassol", 230); fora(); ok(c.valores().cliente_id === "", "ainda não respondeu"); await espera(200); ok(c.valores().cliente_id === "12", "a resposta que chegou depois não ligou"); demora = 0; c.destruir();
    c = novo(); e = entrada(c, "cliente"); await digitar(e, "Colégio Girassol"); const livre = linhas().at(-1); ok(livre.textContent === "Usar “Colégio Girassol” sem cadastro", `a linha de usar sem cadastro: "${livre.textContent}"`); tocar(livre); v = c.valores(); ok(v.cliente_id === "" && v.cliente_solto === 1, "pediu sem cadastro e ligou assim mesmo"); c.destruir();
    // nome de cliente é texto, nunca HTML
    c = novo(); e = entrada(c, "cliente"); await digitar(e, "img src"); tocar(linhas()[0]); await espera(20); ok(!w.furou && !c.raiz.querySelector("img") && !w.document.querySelector(".ls-busca-painel img"), "o nome do cliente virou HTML"); c.destruir();
    // cadastrar sem sair
    c = novo(); e = entrada(c, "cliente"); await digitar(e, "Parque Novo"); tocar(aberta().querySelector(".ls-busca-criar")); const ficha = c.raiz.querySelector(".aqc-novo"); ok(!ficha.hidden && ficha.querySelector("input").value === "Parque Novo", "o cadastro não abriu com o nome digitado");
    resposta = { status: "erro", msg: "Informe ao menos um contato." }; tocar(acha(ficha, "Cadastrar e ligar")); await espera(20); ok(ficha.querySelector(".aqc-erro").textContent === "Informe ao menos um contato." && c.valores().cliente === "Parque Novo", "o erro do cadastro não apareceu ou perdeu o nome"); resposta = null;
    ficha.querySelectorAll("input")[1].value = "(11) 90000-0000"; tocar(acha(ficha, "Cadastrar e ligar")); await espera(20); ok(mandados.at(-1).action === "save" && mandados.at(-1).canal_telefone === "whatsapp" && mandados.at(-1).tipo === "comercial", `mandou ${JSON.stringify(mandados.at(-1))}`); ok(c.valores().cliente_id === "99" && ficha.hidden, "o cadastro novo não ficou ligado"); c.destruir();
    ok(documentoCurto("") === "" && documentoCurto("123") === "", "documento que não é documento");
  },
  async lugar() {
    let c = novo(), uf = entrada(c, "estado"), cid = entrada(c, "cidade");
    await digitar(uf, "rs", 5); ok(linhas()[0].textContent.includes("Rio Grande do Sul"), "rs"); tecla(uf, "Enter"); ok(c.valores().uf === "RS", "o Enter não escolheu o estado");
    await digitar(uf, "sao", 5); tecla(uf, "Tab"); ok(c.valores().uf === "SP" && uf.value === "São Paulo", `sao + Tab deu ${c.valores().uf}`); await digitar(uf, "ma", 5); ok(linhas()[0].textContent.includes("Maranhão"), "a sigla exata vem primeiro"); tecla(uf, "Escape"); ok(uf.value === "São Paulo", "Esc não devolveu o estado");
    await digitar(uf, "Narnia", 5); fora(); ok(c.valores().uf === "SP" && uf.value === "São Paulo", "um estado que não existe ficou no campo");
    await espera(5); const antes = chamadas.length; await digitar(cid, "ribeirao", 5); ok(linhas().slice(0, 2).map((l) => l.textContent).join() === "Ribeirão Bonito,Ribeirão Preto", `cidades de SP: ${linhas().map((l) => l.textContent)}`); ok(chamadas.length === antes, "com o estado escolhido a cidade não precisa ir ao servidor a cada letra");
    tocar(linhas()[1]); ok(c.valores().local === "Ribeirão Preto", "cidade"); await digitar(uf, "rs", 5); tecla(uf, "Enter"); await espera(20); ok(c.valores().local === "", `trocou o estado e a cidade de antes ficou: ${c.valores().local}`);
    await digitar(uf, "sp", 5); tecla(uf, "Enter"); await espera(20); for (const [t, certa] of [["embu guacu", "Embu-Guaçu"], ["barbara doeste", "Santa Bárbara d'Oeste"], ["barbara d oeste", "Santa Bárbara d'Oeste"]]) { await digitar(cid, t, 5); ok(linhas()[0]?.textContent === certa, `"${t}" não achou ${certa}`); }
    await digitar(cid, "embu guacu", 5); fora(); ok(c.valores().local === "Embu-Guaçu", "o nome inteiro sem o hífen ficou como endereço"); await digitar(uf, "rs", 5); tecla(uf, "Enter"); await espera(20);
    await digitar(cid, "Av. Exemplo, 100, Centro", 5); fora(); ok(c.valores().local === "Av. Exemplo, 100, Centro", "o endereço escrito à mão se perdeu"); await digitar(uf, "sp", 5); tecla(uf, "Enter"); await espera(20); ok(c.valores().local === "Av. Exemplo, 100, Centro", "trocar o estado apagou o endereço"); c.destruir();
    c = novo(); cid = entrada(c, "cidade"); await digitar(cid, "salva"); ok(linhas()[0].textContent.includes("Salvador") && linhas()[0].textContent.includes("BA"), "sem estado, a cidade diz de qual é"); tecla(cid, "Enter"); ok(c.valores().uf === "BA", "a cidade não trouxe o estado"); c.destruir();
    // o lugar do cadastro entra no vazio, não por cima do que a pessoa escreveu, e pode ser pedido
    c = novo({ cidade: "Salvador", uf: "BA" }); const e = entrada(c, "cliente"); await digitar(e, "campinas"); tecla(e, "Enter"); ok(c.valores().local === "Salvador" && c.valores().uf === "BA", "escolher o cliente apagou o lugar da obra"); tocar(acha(selo(c), "Usar Campinas - SP")); ok(c.valores().local === "Campinas" && c.valores().uf === "SP", "usar o lugar do cadastro"); ok(!acha(selo(c), "Usar Campinas"), "o botão ficou depois de usado");
    await digitar(e, "porto"); tecla(e, "Enter"); ok(c.valores().local === "Porto Alegre", "o lugar que veio de um cadastro acompanha a troca de cliente"); c.destruir();
    c = novo({ cliente: "Buffet Alegria", ligado: CADASTRO[1], cidade: "Porto Alegre", uf: "RS" }); const v = c.valores(); ok(v.cliente_id === "9" && v.uf === "RS" && v.local === "Porto Alegre", `abrir e guardar sem mexer mudou o projeto: ${JSON.stringify(v)}`); c.destruir();
    ok(emOrdem([{ rotulo: "Amparo" }, { rotulo: "Paraná" }, { rotulo: "São Pará" }], "par").map((o) => o.rotulo).join() === "Paraná,São Pará,Amparo", "a ordem do que completa");
  },
  async teclado() {
    const c = novo(), e = entrada(c, "cliente"); ok(e.getAttribute("role") === "combobox" && c.raiz.querySelector(`label[for="${e.id}"]`).textContent === "Cliente", "o campo não tem nome para o leitor de tela");
    await digitar(e, "alegria"); const ativa = () => w.document.getElementById(e.getAttribute("aria-activedescendant")); ok(e.getAttribute("aria-expanded") === "true" && aberta().getAttribute("role") === "listbox" && aberta().id === e.getAttribute("aria-controls"), "lista não ligada ao campo"); ok(ativa() === linhas()[0], "a primeira já fica marcada");
    tecla(e, "ArrowDown"); ok(ativa() === linhas()[1] && ativa().classList.contains("marcado"), "seta para baixo"); tecla(e, "ArrowDown"); tecla(e, "ArrowDown"); ok(ativa() === linhas()[0], "depois da última volta à primeira"); tecla(e, "ArrowUp"); ok(ativa().textContent.includes("sem cadastro"), "seta para cima"); tecla(e, "ArrowDown"); tecla(e, "ArrowDown"); tecla(e, "Enter"); ok(c.valores().cliente_id === "9", "o Enter pegou outra linha"); ok(!aberta() && !e.hasAttribute("aria-activedescendant"), "a lista ficou aberta");
    await digitar(e, "colegio"); let subiu = false; const v = () => { subiu = true; }; w.document.addEventListener("keydown", v); tecla(e, "Escape"); w.document.removeEventListener("keydown", v); ok(!aberta() && e.value === "Buffet Alegria" && c.valores().cliente_id === "9" && !subiu, "Esc fecha só a lista e devolve o que valia");
    // entrar num campo já preenchido seleciona o que está lá: digitar troca, não emenda; o segundo toque põe o cursor
    entrada(c, "estado").focus(); e.focus(); ok(e.selectionStart === 0 && e.selectionEnd === e.value.length && e.value.length > 0, "o texto de antes não ficou selecionado"); e.setSelectionRange(3, 3); tocar(e); ok(e.selectionEnd - e.selectionStart === e.value.length, "o primeiro toque desfez a seleção"); e.setSelectionRange(3, 3); tocar(e); ok(e.selectionStart === 3 && e.selectionEnd === 3, "o segundo toque não deixou corrigir uma letra"); tecla(e, "Escape");
    // campo vazio: Enter não escolhe a primeira sugestão que apareceu sozinha
    const d = novo(), f = entrada(d, "cliente"); f.focus(); await espera(260); ok(linhas().length === 4, "o campo vazio mostra sugestões"); tecla(f, "Enter"); ok(d.valores().cliente_id === "", "Enter no campo vazio ligou alguém"); ok(w.document.querySelectorAll(".ls-busca-painel:not([hidden])").length === 0, "uma lista por vez");
    entrada(d, "estado").focus(); entrada(d, "cidade").focus(); ok(w.document.querySelectorAll(".ls-busca-painel:not([hidden])").length === 1, "duas listas abertas"); c.destruir(); d.destruir(); ok(!w.document.querySelector(".ls-busca-painel"), "lista solta na página depois de fechar a janela");
  },
  async deantes() {
    const vistos = [], b = w.LSBusca.criar({ nome: "item", opcoes: [{ valor: 1, rotulo: "Cama elástica" }, { valor: 2, rotulo: "Mesa de disco", detalhe: "R$ 10" }], aoEscolher: (o) => vistos.push(o && o.valor) }); w.document.body.append(b.elemento); const e = b.entrada;
    await digitar(e, "elastica", 5); ok(linhas().length === 1 && !e.hasAttribute("aria-activedescendant"), "filtro de sempre"); tecla(e, "Enter"); ok(b.valor() === "1" && vistos.join() === "1", "Enter escolhe a primeira"); await digitar(e, "mesa", 5); fora(); ok(e.value === "Cama elástica" && b.valor() === "1", "fechar devolve o que está valendo, sem escolher");
    await digitar(e, "Mesa de disco", 5); tecla(e, "Tab"); ok(b.valor() === "1" && !aberta(), "Tab fecha a lista e não escolhe quem não pediu"); tocar(b.elemento.querySelector(".ls-busca-limpar")); ok(b.valor() === "" && linhas().length === 2, "limpar"); b.destruir();
    let resposta = [{ valor: "5", rotulo: "Hotel", detalhe: "Comercial" }], r = w.LSBusca.criar({ minimoBusca: 2, carregar: async () => resposta, jaFiltrado: true }); w.document.body.append(r.elemento); await digitar(r.entrada, "gramado"); ok(r.entrada.value === "gramado", "a resposta apagou o que se digitava"); ok(linhas().length === 1, "o servidor achou pela cidade e a tela escondeu"); tecla(r.entrada, "Enter"); ok(r.valor() === "5", "remoto"); r.destruir();
    r = w.LSBusca.criar({ carregar: async () => resposta }); w.document.body.append(r.elemento); await digitar(r.entrada, "gramado"); ok(linhas().length === 0, "sem jaFiltrado a tela confere como antes"); r.destruir();
  },
};
const parte = process.argv[2]; await PARTES[parte](); console.log(`${parte}: ${feitas} conferidas, ${mal} com falha`); process.exit(mal || !feitas ? 1 : 0);
