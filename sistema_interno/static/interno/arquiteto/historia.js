/* ======================================================================
   O QUE ACONTECE AQUI: o nome e a função de cada peça de um projeto e o
   caminho que a criança faz lá em cima, em palavras.

     vidaDaPeca(b)              { nome, faz, como } do bloco: o que o próprio bloco diz
                                (vidaDe, mundo.js) ou o que está escrito aqui
     historiaDe(doc, catalogo)  { pecas: [{ nome, faz, como, icone, n }], percursos: ["Sobe pelo ... › ..."] }

   O percurso só sai do que está ligado DE VERDADE no desenho: as `ligacoes`
   que o mundo devolve e, no brinquedão, os pisos que se encostam. Onde não há
   ligação, não se diz que há. Só cálculo.
   ====================================================================== */
import * as Mundo from "./mundo.js";
import { BLOCOS, camadasDe, limparBlocos } from "./blocos.js";
import { pecasDaArea } from "./estruturas.js";
import { nomeDe } from "./motor.js";

/** O brinquedão e o parque de trampolins: [nome, o que acontece, o que a criança faz]. */
const VIDA = {
  campo: ["Campo do Estádio", "Futebol de verdade dentro do brinquedo, com gol dos dois lados e torcida no fundo.", "Chuta, defende e comemora com quem passa por cima."],
  loja: ["Lojinha", "Balcão, prateleira e caixa na altura da criança.", "Compra, vende, cozinha e atende os amigos."], piscina: ["Piscina de Bolinhas", "As bolinhas amortecem a chegada de quem desce.", "Mergulha, joga para o alto e procura quem se escondeu."],
  cubos: ["Piscina de Cubos", "Cubos de espuma que afundam e seguram o salto.", "Pula sem medo e sai escalando."], cama: ["Cama de Pular", "A lona devolve o pulo, com as molas cobertas e rede em volta.", "Pula, gira e gasta energia."],
  percurso: ["Percurso de Espuma", "Formas macias no caminho, uma diferente da outra.", "Passa por cima, por baixo e pelo meio."], escorregador: ["Escorregador", "A descida que fecha a volta.", "Desce e corre para subir de novo."],
  piso: ["Mirante da Janela", "Um andar com janela para ver o salão de cima.", "Para, olha e acena para quem ficou embaixo."], ondas: ["Ponte das Ondas", "Fitas onduladas que afundam a cada passo.", "Atravessa equilibrando, de onda em onda."],
  tunel: ["Túnel de Tela", "Passagem redonda, com vista para os dois lados.", "Atravessa engatinhando."], redev: ["Rede em V", "O chão vira rede e balança.", "Atravessa com um pé de cada lado."], sacos: ["Corredor dos Sacos", "Sacos macios pendurados que empurram de volta.", "Abre caminho no empurrão."],
  rolos: ["Passagem dos Rolos", "Rolos de espuma que giram quando a criança passa.", "Se espreme no meio e sai do outro lado."], triangulos: ["Obstáculos de Espuma", "Degraus e cunhas macias no caminho.", "Sobe, desce e pula cada um."], almofadas: ["Aperto de Espuma", "Duas almofadas que só abrem para quem empurra.", "Passa espremida e rindo."], varas: ["Floresta de Varas", "Varas macias penduradas que balançam.", "Atravessa sem ver o outro lado."],
  toboga: ["Tobogã em Espiral", "O tubo dá a volta na torre e solta a criança lá embaixo.", "Desce girando."], subida: ["Subida de Patamares", "De meio em meio piso, até o andar de cima.", "Sobe no próprio ritmo."], redonda: ["Torre das Argolas", "Argolas com rede, uma em cima da outra.", "Escala por dentro até o alto."], muro: ["Muro das Ondas", "Parede de ondas furadas, do chão ao topo.", "Escolhe o furo e escala."], torre: ["Torre de Observação", "Leva ao piso mais alto do brinquedo.", "Sobe e vê o salão inteiro."],
  camas: ["Camas Elásticas", "Uma cama por criança, com as molas cobertas.", "Pula de cama em cama."], basquete: ["Enterrada", "A cama joga a criança na altura da cesta.", "Pula e enterra."], inclinada: ["Parede de Salto", "Camas inclinadas nas duas pontas.", "Corre, bate na parede e volta."], queimada: ["Arena da Queimada", "Queimada em cima das camas, com rede dos lados.", "Desvia pulando."], fosso: ["Mergulho na Espuma", "Cubos fundos que seguram qualquer salto.", "Salta e afunda."],
  rampa: ["Rampa do Voo", "O trampolim inclinado lança para dentro da espuma.", "Corre, bate e voa."], pulo: ["Plataforma do Pulo", "Um degrau alto na beira da espuma.", "Toma coragem e pula."], escalada: ["Parede de Escalada", "Agarras até o alto, com espuma embaixo.", "Escala e se solta."], ninja: ["Desafio Ninja", "Argolas, cordas e barras sobre a espuma.", "Atravessa sem cair."], wipeout: ["Braços Giratórios", "Dois braços macios giram devagar sobre as camas.", "Pula um e se abaixa do outro."],
  cotonete: ["Duelo na Trave", "Dois de cada vez, sobre a espuma.", "Tenta derrubar o amigo com o bastão macio."], equilibrio: ["Tronco do Equilíbrio", "Um tronco redondo sobre a espuma.", "Atravessa de braços abertos."], radical: ["Barra de Macaco", "Barras no alto, com espuma embaixo.", "Atravessa pendurada."], escorrega: ["Escorregador das Bolinhas", "Sobe os degraus e a descida acaba nas bolinhas.", "Desce e mergulha."], tirolesa: ["Tirolesa", "Um trilho alto cruza por cima da espuma.", "Segura, voa e se solta no fim."],
  paredao: ["Paredão de Salto", "Uma parede inteira de camas inclinadas, de fora a fora.", "Corre, sobe na parede e volta voando."], obstaculo: ["Ponte de Espuma", "Um bloco baixo no meio das camas.", "Pula por cima ou passa por baixo."], tobespuma: ["Mergulho do Escorregador", "Sobe os degraus altos e desce direto nos cubos.", "Desce e afunda na espuma."], trapezio: ["Trapézio de Circo", "A barra balança por cima da espuma.", "Segura, balança e se solta."],
};
/** As áreas que não são de blocos. */
const VIDA_DA_AREA = {
  vila: ["Rua das Lojinhas", "Lojas de faz de conta embaixo e um andar inteiro de brincar em cima.", "Compra, sobe pelas ondas e desce de tobogã."], linha: ["Brinquedão em Linha", "Um percurso só, do começo ao fim, encostado na parede.", "Sobe, atravessa e desce na piscina."], brinquedao: ["Brinquedão em Torres", "Torres ligadas por pisos, redes e túneis.", "Sobe por uma e desce por outra."],
  kids: ["Ilha do Pulo", "Camas e cubos juntos, com degrau macio em volta.", "Pula na cama e mergulha nos cubos."], camakids: ["Cama de Pular", "Uma cama com tela em volta.", "Pula à vontade."], baby: ["Cantinho dos Bebês", "Tudo baixo e macio, com cerca e piscina rasa, de 0 a 3 anos.", "Engatinha, sobe a rampa e escorrega."], campo: ["Campo de Jogo", "Quadra com gol, cesta ou rede, na medida da sala.", "Joga em time."],
  esportivo: ["Quadra dos Pequenos", "Traves e cestas na altura das crianças.", "Joga, arremessa e escala."], trampolim: ["Praça dos Trampolins", "Camas em grade, espuma e pista de enterrada.", "Pula, enterra e mergulha."], ninja: ["Circuito Ninja", "Obstáculos em raias, sobre piso macio.", "Corre contra o amigo ao lado."],
};
const daqui = (l) => l && { nome: l[0], faz: l[1], como: l[2] };
export function vidaDaPeca(b) {
  let v = null; try { v = Mundo.vidaDe ? Mundo.vidaDe(b) : null; } catch (e) { v = null; } const B = BLOCOS[b.t] || {};
  if (v && v.nome) return { nome: v.nome, faz: v.faz || "", como: v.como || "" };
  return daqui(VIDA[b.t]) || { nome: B.nome || "Peça", faz: B.sub ? B.sub[0].toUpperCase() + B.sub.slice(1) + "." : "", como: "" };
}

const DELE = /^(mapa|planeta|cometa|cinema|panda|tema)$/i, DELA = /^(nave|torre|ponte|árvore|rede|parede|muralha|arte|nuvem|viagem|passagem|estação|gruta)$/i;
/** "pelo" ou "pela", pela primeira palavra do nome. */
const pelo = (nome) => { const p = nome.split(" ")[0], s = /s$/.test(p) && !/^(gás|ônibus)$/i.test(p); return (DELA.test(p) || (/as?$/i.test(p) && !DELE.test(p)) ? "pela" : "pelo") + (s ? "s" : "") + " " + nome; };
const encostam = (a, b) => { const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), z = Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z); return x >= 0 && z >= 0 && x + z > 0; };
/** O caminho mais comprido, sem voltar atrás, de uma subida até uma descida (`vizinhos[i]` = quem está ligado em i). */
function caminho(n, vizinhos, sobe, desce) {
  let melhor = null, passos = 0; const anda = (i, feito) => { if (++passos > 6000) return; if (feito.length > 1 && desce(i) && (!melhor || feito.length > melhor.length)) melhor = feito.slice(); if (feito.length > 1 && desce(i)) return; for (const j of vizinhos[i]) if (!feito.includes(j) && !(sobe(j) && !desce(j) && feito.length === 1)) anda(j, [...feito, j]); };
  for (let i = 0; i < n; i++) if (sobe(i)) anda(i, [i]); return melhor;
}
/** O percurso de uma área de blocos, em uma linha. "" se nada está ligado lá em cima. */
export function percursoDe(o, est) {
  const blocos = est && est.blocos ? est.blocos : limparBlocos(o.blocos, o.nx, o.nz), n = blocos.length, viz = blocos.map(() => []); if (!n) return ""; let sobe, desce;
  if (o.area === "mundo") {
    for (const l of (est && est.ligacoes) || []) if (blocos[l.de] && blocos[l.para]) { const meio = Number.isInteger(l.por) && blocos[l.por] && l.por !== l.de && l.por !== l.para ? l.por : -1; for (const [a, b] of meio < 0 ? [[l.de, l.para]] : [[l.de, meio], [meio, l.para]]) { if (!viz[a].includes(b)) viz[a].push(b); if (!viz[b].includes(a)) viz[b].push(a); } }
    const B = (i) => BLOCOS[blocos[i].t] || {}; desce = (i) => !!B(i).desce || ["vulcao", "barco", "boia"].includes(blocos[i].t); sobe = (i) => viz[i].length > 0 && !!B(i).alta && !B(i).liga && !B(i).desce; 
  } else if (o.area === "blocos") {
    const altas = (b) => camadasDe(b).filter((c) => c === 1 || c === 2), cai = (b) => b.t === "escorregador" || b.t === "toboga"; blocos.forEach((a, i) => blocos.forEach((b, k) => { if (i !== k && encostam(a, b) && ((altas(a).length && altas(b).length && altas(a).some((c) => altas(b).includes(c))) || (cai(b) && altas(a).length) || (cai(a) && altas(b).length))) viz[i].push(k); }));
    sobe = (i) => !!(BLOCOS[blocos[i].t] || {}).sobe; desce = (i) => cai(blocos[i]);
  } else return "";
  const c = caminho(n, viz, sobe, desce);
  // sem ligação no alto, a peça que tem escada e descida próprias já é uma volta inteira
  if (!c) { const so = o.area === "mundo" ? blocos.filter((b, i) => desce(i)).sort((a, b) => b.w * b.d - a.w * a.d)[0] : null; return so ? `Sobe e desce ${pelo(vidaDaPeca(so).nome)}${(o.base || "mar") === "mar" ? " › mergulha nas bolinhas" : ""}` : ""; } const nomes = c.map((i) => vidaDaPeca(blocos[i]).nome), meio = [...new Set(nomes.slice(1, -1))].filter((x) => x !== nomes[0] && x !== nomes.at(-1)), fim = o.area === "mundo" && (o.base || "mar") === "mar" ? " › mergulha nas bolinhas" : c.length && blocos.some((b) => ["piscina", "cubos"].includes(b.t) && encostam(b, blocos[c.at(-1)])) ? ` › cai na ${vidaDaPeca(blocos.find((b) => ["piscina", "cubos"].includes(b.t) && encostam(b, blocos[c.at(-1)]))).nome}` : "";
  return `Sobe ${pelo(nomes[0])} › ${(meio.length > 6 ? [...meio.slice(0, 5), `mais ${meio.length - 5} passagens`] : meio).map((x) => x + " › ").join("")}desce ${pelo(nomes.at(-1))}${fim}`;
}
/** As peças principais primeiro: as do brinquedo grande, depois as que se repetem menos. */
export function historiaDe(doc, catalogo) {
  const m = new Map(), percursos = [], poe = (v, icone, peso) => { const x = m.get(v.nome) || { ...v, icone, n: 0, peso: 0 }; x.n++; x.peso = Math.max(x.peso, peso); m.set(v.nome, x); };
  for (const o of [...doc.objetos].filter((o) => o.tipo === "area").sort((a, b) => b.w * b.d - a.w * a.d)) {
    if (o.blocos && o.blocos.length) { for (const b of limparBlocos(o.blocos, o.nx, o.nz)) { if (b.t === "vao" || b.t === "entrada") continue; const B = BLOCOS[b.t]; poe(vidaDaPeca(b), B.icone, (B.heroi ? 60 : B.sobe || b.t === "toboga" || B.desce ? 30 : 10) + b.w * b.d); } let est = null; try { est = o.area === "mundo" ? pecasDaArea(o, doc.espaco, doc.tema) : null; } catch (e) { est = null; } const p = percursoDe(o, est); if (p) percursos.push(p); } else { const v = daqui(VIDA_DA_AREA[o.area]), a = (catalogo.areas || {})[o.area] || {}; poe(v || { nome: nomeDe(o, catalogo), faz: a.sub || "", como: "" }, a.icone || "bi-bricks", 20 + Math.min(20, (o.w * o.d) / 3)); }
  }
  return { pecas: [...m.values()].sort((a, b) => b.peso - a.peso), percursos };
}
