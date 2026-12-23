/* A mensagem e o endereço do WhatsApp, sem tela (LEIA-ME-V10, seção 204). Telefones e nomes inventados. */
import assert from "node:assert/strict";
import { numeroDoWhatsApp, enderecoDoWhatsApp, telefoneBonito, mensagemPronta } from "../static/interno/arquiteto/mandar.js";

for (const t of ["(11) 95555-0000", "011 95555-0000", "+55 11 95555-0000", "5511955550000"]) assert.equal(numeroDoWhatsApp(t), "5511955550000", t);
assert.equal(numeroDoWhatsApp("(11) 3555-0000"), "551135550000");
for (const t of ["", null, "955550000", "11 9", "sem número", "55119555500001234"]) assert.equal(numeroDoWhatsApp(t), "", `${t} não é telefone inteiro`);
assert.equal(telefoneBonito("5511955550000"), "(11) 95555-0000"); assert.equal(telefoneBonito("1135550000"), "(11) 3555-0000"); assert.equal(telefoneBonito(""), "");

const url = "https://exemplo.test/opcoes/abc/", sala = { largura: 12, comprimento: 8 }, tres = mensagemPronta({ nome: "Buffet Estrela Inventada", quantos: 3, sala, url });
assert.match(tres, /^Olá, Buffet Estrela Inventada!/); assert.match(tres, /3 ideias/); assert.match(tres, /12,00 × 8,00 m/); assert.ok(tres.endsWith(url), "o link fica no fim, sozinho na linha");
assert.match(mensagemPronta({ quantos: 1, sala, url }), /^Olá! .*\n\nPreparei uma ideia/); assert.match(mensagemPronta({ url }), /O projeto do seu espaço está pronto/);
assert.doesNotMatch(mensagemPronta({ url }), /undefined|null|NaN/);

const zap = new URL(enderecoDoWhatsApp("(11) 95555-0000", tres)); assert.equal(zap.origin + zap.pathname, "https://wa.me/5511955550000"); assert.equal(zap.searchParams.get("text"), tres, "a mensagem chega inteira, com as linhas e o link");
assert.equal(new URL(enderecoDoWhatsApp("", tres)).pathname, "/", "sem telefone, o WhatsApp abre para escolher o contato");
console.log("ok");
