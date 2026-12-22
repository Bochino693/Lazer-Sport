/* ======================================================================
   MAIS FORMAS PARA O MUNDO DE BOLINHAS (mundo.js): os blocos que nasceram
   das fotos novas do dono. Cada forma tem três partes:
     FORMAS_A_MAIS[t]   o cadastro do bloco (o mesmo formato de BLOCOS_DO_MUNDO)
     MONTAR_FORMA[t]    de bloco para peças; devolve o topo, em metros
     desenhos-formas.js o desenho em 3D de cada peça nova
   Só cálculo: roda no Worker do motor.

   As marcas do cadastro (`passa`, `grande`, `fechado`, `bocas`, `escada`...)
   são as de mundo.js. `vida`: o nome do brinquedo, o que acontece nele, o que
   a criança faz e o que a fábrica põe para isso acontecer.
   ====================================================================== */
export const FORMAS_A_MAIS = {
  carrossel: { nome: "Carrossel", w: 3, d: 3, min: [2, 2], max: [4, 4], icone: "bi-umbrella", cor: "#f59e42", feitios: ["lona", "xicaras", "bichinhos"], sub: "gira devagar, com lugares de montar" },
  tambor: { nome: "Torre tambor", w: 4, d: 4, min: [4, 4], max: [6, 6], icone: "bi-hurricane", cor: "#f0a92e", alta: 1, desce: 1, vira: 1, padrao: "frente", heroi: 1, grande: 1, completo: 1, feitios: ["cores", "listrado", "cristal"], bocas: ["tras", "esq"], casas: { tras: [0, 1], esq: [0, 1] }, escada: "dentro", sub: "redonda no alto, com tubo que desce girando" },
  tunelar: { nome: "Túnel no ar", w: 3, d: 1, min: [2, 1], max: [8, 8], icone: "bi-link-45deg", cor: "#ffc51f", alta: 1, liga: 1, passa: 1, feitios: ["aros", "malha", "vigias"], sub: "atravessa de uma torre para a outra" },
  laser: { nome: "Túnel de luz", w: 2, d: 2, min: [2, 2], max: [3, 6], icone: "bi-lightning-charge", cor: "#19a8c9", vira: 1, padrao: "frente", passa: 1, fechado: 1, feitios: ["laser", "arcoiris", "estrelado"], sub: "escuro por dentro, com luzes que se cruzam" },
  casulos: { nome: "Árvore de casulos", w: 3, d: 3, min: [2, 2], max: [4, 4], icone: "bi-balloon", cor: "#f2b233", feitios: ["casulo", "gota", "lanterna"], sub: "tronco listrado com ninhos pendurados" },
  castelo: { nome: "Castelo redondo", w: 4, d: 5, min: [4, 5], max: [5, 7], icone: "bi-bricks", cor: "#e86a92", alta: 1, desce: 1, vira: 1, padrao: "frente", heroi: 1, grande: 1, completo: 1, feitios: ["torreoes", "bolo", "tenda"], sub: "sobe por dentro e sai pelo arco, escorregando" },
  cordas: { nome: "Percurso de cordas", w: 4, d: 4, min: [3, 3], max: [5, 5], icone: "bi-diagram-2", cor: "#f0a92e", feitios: ["balas", "bolinhas"], sub: "quatro travessias penduradas, de ilha em ilha" },
  trem: { nome: "Trenzinho", w: 4, d: 1, min: [3, 1], max: [7, 7], icone: "bi-train-front", cor: "#e2574c", passa: 1, feitios: ["maria", "bonde"], sub: "atravessa por dentro, da locomotiva ao último vagão" },
};
const v4 = (nome, faz, como, mecanismo) => ({ nome, faz, como, mecanismo }), VIDA = {
  carrossel: { "": v4("Carrossel dos Pocotós", "Gira devagar enquanto os cavalinhos sobem e descem.", "Monta, segura no mastro e dá a volta.", "Plataforma sobre rolamento com motorredutor de partida e parada suaves, excêntrico nos mastros e botão do monitor. Motor a dimensionar."), xicaras: v4("Chá Maluco", "As xícaras rodam em volta do bule.", "Senta na xícara e gira o volante do meio para rodar mais.", "Plataforma com motorredutor lento; cada xícara sobre rolamento próprio, movida pela criança. Motor a dimensionar."), bichinhos: v4("Carrossel do Quintal", "Pato, coelho e caracol passeiam embaixo do cogumelo.", "Escolhe um bicho, monta e dá a volta.", "Plataforma sobre rolamento com motorredutor de partida e parada suaves. Motor a dimensionar.") },
  tambor: { "": v4("Torre Rodamundo", "As bolinhas descem pelo tubo e mostram o caminho da volta.", "Chega ao tambor do alto, senta na boca e desce girando até o mar.", "Tubo de fibra em gomos aparafusados, com mastro e braços de aço; boca de alimentação de bolinhas no alto."), cristal: v4("Torre de Cristal", "Quem está fora vê a criança e as bolinhas descendo por dentro.", "Senta na boca e desce girando pelo tubo transparente.", "Gomos de policarbonato e fibra alternados, com mastro e braços de aço.") },
  tunelar: { "": v4("Túnel das Nuvens", "As luzes correm pelos aros e mostram para onde ir.", "Engatinha de uma torre para a outra vendo o mar por baixo.", "Aros de aço revestidos, rede de nó fechado e fita de LED de baixa tensão em sequência."), vigias: v4("Submarino das Alturas", "As vigias acendem quando alguém passa.", "Engatinha por dentro e espia pelas janelas redondas.", "Tubo de fibra em gomos, vigias de policarbonato e sensor de presença.") },
  laser: { "": v4("Túnel dos Raios", "Riscos de luz se cruzam e piscam no escuro.", "Atravessa sem encostar nos raios.", "Fita de LED de baixa tensão atrás de acrílico (nada de laser de verdade), sensor de presença e luz de emergência."), arcoiris: v4("Túnel do Arco-íris", "Os anéis de luz acendem um atrás do outro.", "Atravessa correndo atrás da luz.", "Anéis de LED de baixa tensão com controlador de sequência e luz de emergência."), estrelado: v4("Túnel das Estrelas", "O céu gira devagar em volta de quem passa.", "Atravessa e procura os planetas.", "Fibra óptica no teto, LED de baixa tensão e luz de emergência.") },
  casulos: { "": v4("Árvore dos Casulos", "Os casulos balançam de leve, cada um no seu tempo.", "Entra num casulo, senta na almofada e se balança.", "Casulo de fibra com almofada, preso por destorcedor e cabo duplo, com giro travado."), lanterna: v4("Árvore das Lanternas", "As lanternas balançam e acendem por dentro.", "Entra numa lanterna, senta e lê um livrinho.", "Gomos de tecido sobre aro de aço, LED de baixa tensão no teto, destorcedor e cabo duplo.") },
  castelo: { "": v4("Castelo do Escorrega", "As bandeiras viram com o vento e as luzes correm em volta.", "Sobe por dentro, espia pelas janelas e sai escorregando pelo arco.", "Casca de fibra em gomos sobre andar de aço, bandeiras em bucha com ventilador escondido e LED de baixa tensão em sequência."), bolo: v4("Castelo de Bolo", "As velas piscam e a cobertura brilha.", "Sobe por dentro do bolo e sai escorregando pela fatia.", "Casca de fibra em gomos, velas de acrílico com LED de baixa tensão que tremula."), tenda: v4("Tenda da Rainha", "As luzes correm em volta do andar de cima.", "Sobe por dentro, acena da janela e desce pelo arco.", "Casca de fibra em gomos e LED de baixa tensão com controlador de sequência.") },
  cordas: v4("Travessia das Ilhas", "Os discos e os cubos balançam a cada passo.", "Vai de ilha em ilha: pisa nos discos, cruza a ponte, abraça os cubos e engatinha na rede.", "Quadro de tubo de aço com cordas de 16 mm, destorcedores e grampos escondidos; cada peça sai para lavar."),
  trem: { "": v4("Maria Bolinha", "As rodas giram e a chaminé solta fumacinha de espuma.", "Entra pelo último vagão, engatinha pela caldeira e sai na frente.", "Rodas de fibra sobre bucha com motorredutor lento e proteção; apito no botão da cabine. Motor a dimensionar."), bonde: v4("Bonde da Praça", "As rodas giram e as luzes correm pelo teto.", "Entra por uma ponta, senta, toca o sino e sai pela outra.", "Rodas de fibra sobre bucha com motorredutor lento e proteção; LED de baixa tensão. Motor a dimensionar.") },
};
for (const k of Object.keys(VIDA)) FORMAS_A_MAIS[k].vida = VIDA[k];
export const NOMES_DOS_FEITIOS_A_MAIS = {
  torreoes: "Torreões", bolo: "Bolo de festa", tenda: "Tenda de corações", balas: "Cubos de bala", maria: "Maria-fumaça", bonde: "Bonde",
  lona: "Lona listrada", xicaras: "Xícaras", bichinhos: "Bichinhos", cores: "Tubo de cores", listrado: "Tubo listrado", cristal: "Tubo transparente", aros: "Aros e rede", malha: "Malha aberta", vigias: "Com vigias",
  laser: "Riscos de luz", arcoiris: "Anéis de luz", estrelado: "Céu estrelado", casulo: "Casulos", gota: "Cadeirinhas", lanterna: "Lanternas",
};
const qual = (t, f) => Math.max(0, FORMAS_A_MAIS[t].feitios.indexOf(f));

export const MONTAR_FORMA = {
  castelo({ L, P, M, Y, teto, f, cor, c2, c3, K, F, por, mesa, subir, regras, a3, m2c }) {
    const R = Math.min(L / 2 - 0.08, 2), zc = -P / 2 + R + 0.12, z1 = zc + 0.5, fim = P / 2 - 0.25, comp = fim - z1, y = a3(Math.min(Y, M + comp * 0.8)), h = a3(Math.min(teto - 0.03, y + 1.85)), q = R * 0.66, l = 0.85;
    mesa(-q, zc - R * 0.7, q, z1, y, { cor: c2 }); subir(-q + l / 2 + 0.045, zc - R * 0.7 + l / 2 + 0.045, l, y);
    por("castelo_redondo", 0, 0, zc, { diametro: R * 2, altura: h, piso: y, vao: 1.12, vaoalto: a3(y - 0.06), feitio: qual("castelo", f) }, 0, cor, { cor2: c2, cor3: K.claro, texto: F.join(" ") });
    por("escorregador_largo", 0, 0, (z1 + fim) / 2, { largura: 0.98, altura: y, comprimento: comp, pistas: 1, fim: M, onda: 0 }, 0, c3, { cor2: c2, cor3: K.claro });
    for (const s of [-1, 1]) por("balaustrada", s * (0.49 + (q - 0.49) / 2), y, z1, { largura: q - 0.49, altura: 0.95 }, 0, c2, { cor2: K.claro });
    regras.push(`Castelo: piso a ${m2c(y)} m, janelas fechadas com policarbonato e escorregador de 1 m de largura saindo pelo arco, com 1,50 m de chegada livre.`); return h;
  },
  cordas({ L, P, M, teto, f, cor, c2, K, F, V, por, regras, entre, a3, m2c }) {
    const l = Math.min(L - 0.06, 4.8), p = Math.min(P - 0.06, 4.8), h = a3(entre(teto - 0.6, 2.05, 2.7)), y0 = a3(M + 0.38), hx = l / 2 - 0.5, hz = p / 2 - 0.5;
    for (const [x, z] of [[-hx, hz], [hx, hz], [hx, -hz], [-hx, -hz]]) por("coluna", x, 0, z, { altura: h, diametro: V.pe, lados: V.tubo }, 0, K.escuro);
    for (const s of [-1, 1]) { por("barra", 0, h - V.trave, s * hz, { comprimento: hx * 2, diametro: V.trave, lados: V.tubo }, 0, K.escuro); por("barra", s * hx, h - V.trave, 0, { comprimento: hz * 2, diametro: V.trave, lados: V.tubo }, 90, K.escuro); }
    por("percurso_cordas", 0, 0, 0, { largura: l, profundidade: p, altura: h, bico: a3(Math.min(teto - 0.18, h + 0.45)), piso: y0, feitio: qual("cordas", f) }, 0, cor, { cor2: c2, cor3: K.claro, texto: F.join(" ") });
    regras.push(`Percurso de cordas a ${m2c(y0)} m do chão e ${m2c(y0 - M)} m acima das bolinhas: uma criança por travessia e 60 cm livres em volta.`); return Math.min(teto - 0.02, h + 0.6);
  },
  trem({ L, P, M, teto, f, cor, c2, K, F, por, regras, entre }) {
    const deX = L >= P, c = Math.max(L, P) - 0.08, w = Math.min(Math.min(L, P) - 0.12, 1.05), pe = M ? M + 0.04 : 0.12, h = entre(teto - 0.05, pe + 1.5, pe + 2.05);
    por("trenzinho", 0, 0, 0, { comprimento: c, largura: w, altura: h, pe, feitio: qual("trem", f) }, deX ? 0 : 90, cor, { cor2: c2, cor3: K.claro, texto: F.join(" ") }); regras.push("Trenzinho parado (só as rodas giram, com proteção), aberto nas duas pontas."); return h;
  },
  carrossel({ menor, M, teto, f, cor, c2, K, F, por, regras, entre }) {
    const D = Math.min(menor - 0.08, 3.6), pe = M ? M + 0.1 : 0.2, h = entre(teto - 0.12, pe + 1.8, pe + 1.6 + D * 0.32), n = D > 2.6 ? (f === "xicaras" ? 5 : 6) : 4;
    por("carrossel", 0, 0, 0, { diametro: D, altura: h, base: pe, lugares: n, feitio: qual("carrossel", f) }, 0, cor, { cor2: c2, cor3: K.claro, texto: F.join(" ") });
    regras.push(`Carrossel de ${n} lugares: motor de baixa rotação com parada suave, monitor no botão e 60 cm livres em volta.`); return h;
  },
  tambor({ L, P, M, Y, teto, f, cor, c2, c3, K, F, por, mesa, subir, regras, a3, m2c, vaos, passar, dentroDe, giroPara, ladosV, livreDeEscada, bolas }) {
    const rh = 0.56, dt = 0.72, R = Math.min(1.5, (Math.hypot(L, P) - 2 * (rh + dt / 2) - 0.35) / 2.62, Math.min(L, P) * 0.36), xc = -L / 2 + R + 0.06, zc = -P / 2 + R + 0.06, xe = L / 2 - rh - dt / 2 - 0.05, ze = P / 2 - rh - dt / 2 - 0.12, porta = (Math.atan2(xe - xc, ze - zc) * 180) / Math.PI - (Math.asin(rh / R) * 180) / Math.PI, q = R * 0.62, cab = Math.min(1.5, teto - Y - 0.04), l = q * 2 - 0.09;
    mesa(xc - q, zc - q, xc + q, zc + q, Y, { cor: c2 }); if (!livreDeEscada) subir(xc, zc, l, Y, giroPara([...ladosV, "frente"]) ?? 0);
    const daqui = vaos.map((v) => ({ ...v, o: a3(v.o - (v.lado === "esq" ? zc : xc)) })), grau = (v) => { const k = dentroDe(v, R); return a3((Math.atan2(v.lado === "esq" ? -k : v.o, v.lado === "esq" ? v.o : -k) * 180) / Math.PI); };
    por("cabine_tambor", xc, Y - 0.02, zc, { diametro: R * 2, altura: cab, porta: a3(porta), furo: dt + 0.1, coroa: teto - Y - cab - 0.03, feitio: qual("tambor", f), poco: livreDeEscada ? 0 : l / 2 + 0.045, porta0: daqui[0] ? grau(daqui[0]) : -999, porta1: daqui[1] ? grau(daqui[1]) : -999 }, 0, cor, { cor2: c2, cor3: K.claro, texto: F.join(" ") });
    por("colunas_curvas", xc, 0, zc, { altura: Y - 0.12, raio0: R * 0.93, raio1: R * 0.99 + 0.02, quantidade: 4 }, 0, f === "listrado" ? c3 : cor, { cor2: c2, cor3: "#fff3d0" });
    por("tubo_helice", 0, 0, 0, { largura: L, profundidade: P, altura: Y, diametro: dt, raio: rh, xc, zc, xe, ze, torre: R, voltas: 1, fim: M, feitio: qual("tambor", f) }, 0, cor, { cor2: c2, cor3: K.claro, texto: F.join(" ") + ";" + bolas });
    for (const [i, v] of vaos.entries()) passar(v, (v.lado === "esq" ? -xc : -zc) + dentroDe(daqui[i], R) - 0.12, c2);
    regras.push(`Torre tambor: piso a ${m2c(Y)} m com parede fechada de ${m2c(cab)} m em volta; tubo helicoidal de 72 cm, descida sentada e um por vez.`); return Y + cab;
  },
  tunelar({ b, L, P, Y, teto, f, cor, c2, K, F, por, mesa, regras, m2c, bloco }) {
    const emX = b.w >= b.d, l = emX ? L : P, D = Math.min(1.12, teto - Y - 0.1); if (!emX) bloco.g = 90;
    mesa(-l / 2 + 0.015, -0.4, l / 2 - 0.015, 0.4, Y, { cor: c2 }); por("tunel_aros", 0, Y - 0.06, 0, { comprimento: l, diametro: D, feitio: qual("tunelar", f) }, 0, cor, { cor2: c2, cor3: K.claro, texto: F.join(" ") });
    regras.push(`Túnel no ar com ${m2c(l)} m e ${m2c(D)} m de vão, fechado em volta, com piso macio a ${m2c(Y)} m.`); return Y + D;
  },
  laser({ L, P, M, teto, f, cor, c2, K, F, por, regras, entre }) {
    const pe = M || 0.06, D = entre(teto - 0.75 - pe, 1.1, Math.min(L - 0.5, 1.75)), h = Math.min(teto - 0.05, D + pe + 0.78);
    por("tunel_luz", 0, 0, 0, { largura: L - 0.06, altura: h, profundidade: P - 0.08, diametro: D, pe, feitio: qual("laser", f) }, 0, cor, { cor2: c2, cor3: K.claro, texto: F.join(" ") });
    regras.push("Túnel de luz: fita de LED de baixa tensão atrás de acrílico (nada de laser de verdade), aberto nas duas pontas e com luz de emergência."); return h;
  },
  casulos({ menor, M, teto, f, cor, c2, K, F, por, regras, entre, m2c }) {
    const D = Math.min(menor - 0.08, 3.4), h = entre(teto - 0.1, 2.1, 2.75), n = D > 2.5 ? 4 : 3;
    por("arvore_casulos", 0, 0, 0, { diametro: D, altura: h, casulos: n, mar: M, feitio: qual("casulos", f) }, 0, cor, { cor2: c2, cor3: K.claro, texto: F.join(" ") });
    regras.push(`Árvore de casulos: ${n} ninhos de até 60 kg, com giro travado e assento a no máximo ${m2c(M + 0.45)} m do chão.`); return h;
  },
};
