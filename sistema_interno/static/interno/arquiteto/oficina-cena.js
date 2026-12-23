/* ======================================================================
   A CENA DO MONTADOR DE OBJETO: a mesma dos espaços (cena.js), que desenha
   também o que só existe aqui, a máquina de vocês e o arquivo 3D. As fotos
   dos cartões e o editor de adesivos pedem por ela.

     criarCenaDaOficina(T, extras, daqui) -> a cena; daqui(o, op) desenha a máquina e o arquivo
     ouvirQueda(palco, { grupos, tirar, cena, desenhar })
         o vídeo do aparelho caiu e o navegador apagou as pinturas: larga
         tudo, nasce de novo e desenha outra vez (o jeito de arquiteto.js)
   ====================================================================== */
import { criarCena } from "./cena.js";

export function criarCenaDaOficina(T, extras, daqui) {
  const casa = criarCena(T, extras), cena = {}, vestir = () => Object.assign(cena, casa, { desenharObjeto: (o, doc, cat, op) => (o.tipo === "maquina" || o.tipo === "arquivo" ? daqui(o, op) : casa.desenharObjeto(o, doc, cat, op)), renascer }), esquecem = [];
  function renascer() { casa.renascer(); for (const f of esquecem) f(); vestir(); }
  vestir(); /** Quem guarda pintura própria diz como esquecer. */ cena.aoRenascer = (f) => esquecem.push(f); return cena;
}
export function ouvirQueda(palco, { grupos, tirar, cena, desenhar }) {
  palco.ouvir.voltou = ({ apagadas }) => { if (!apagadas) return; for (const id of [...grupos.keys()]) tirar(id); cena.renascer(); desenhar(); };
}
