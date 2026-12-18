/* =========================================================================
   ls-reveal.js — entrada por rolagem e skeletons.
   -------------------------------------------------------------------------
   Não exige marcação nova nos templates: as seções, os cards das grades e as
   imagens lazy são identificados aqui. Se algo falhar, o failsafe do <head>
   devolve a página inteira visível.
   ========================================================================= */
(function () {
    "use strict";

    var root = document.documentElement;

    /* O <head> agenda um timer que desliga o modo "escondido" se este arquivo
       não rodar. Chegamos até aqui, então o timer pode ser cancelado. */
    if (window.__lsRevealFailsafe) {
        clearTimeout(window.__lsRevealFailsafe);
        window.__lsRevealFailsafe = null;
    }

    var semMovimento = window.matchMedia
        ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
        : false;

    var temObserver = "IntersectionObserver" in window;

    /* Sem suporte a IntersectionObserver a página é entregue pronta. */
    if (!temObserver) {
        root.classList.remove("ls-reveal-on");
    }

    /* ---------------------------------------------------------------------
       1. Descoberta dos blocos que entram em cena
       --------------------------------------------------------------------- */

    var SELETOR_BLOCOS = [
        /* Blocos que ficam ENTRE o cabeçalho e o <main>. Estavam de fora
           porque a lista só olhava para dentro de main e do rodapé -- e o
           visitante passava por eles, no começo da página, sem nenhum
           efeito. É a primeira coisa que ele vê depois do topo. */
        "body > .ls-faixa-marca",
        "body > section",

        "main.content-section > section",
        "main.content-section > article",

        /* Invólucros de layout. Várias páginas embrulham o conteúdo em um
           ou dois <div> (.loja-page > .loja-shell, .maintenance-page >
           .maintenance-shell, .est-page), e as seções viravam netas ou
           bisnetas do <main> -- ficavam de fora por um ou dois degraus.
           Dois níveis cobrem todas as páginas do site hoje; mais do que
           isso começaria a pegar conteúdo de dentro das seções. */
        "main.content-section > div > section",
        "main.content-section > div > article",
        "main.content-section > div > div > section",
        "main.content-section > div > div > article",
        "main.content-section > .ls-home-hero",
        "main.content-section > .ls-home-stats",
        "footer.ls-footer > .ls-footer-grid",
        "footer.ls-footer > .ls-clientes-strip",
        "footer.ls-footer > .ls-app-strip",
        "footer.ls-footer > .ls-footer-bottom"
    ].join(",");

    function elementos(lista) {
        return Array.prototype.slice.call(lista);
    }

    function marcar(el, tipo, atraso) {
        if (!el || el.hasAttribute("data-ls-reveal")) return;
        el.setAttribute("data-ls-reveal", tipo || "up");
        if (atraso) {
            el.style.setProperty("--ls-reveal-delay", atraso + "ms");
        }
    }

    function prepararBlocos() {
        var blocos = elementos(document.querySelectorAll(SELETOR_BLOCOS));

        blocos.forEach(function (bloco, indice) {
            /* A seção inteira entra num movimento só.
               Antes cada card entrava por conta própria, com 55 ms de atraso
               entre eles: numa grade de doze, o último chegava mais de meio
               segundo depois do primeiro, e a seção se montava na frente do
               visitante em vez de já estar lá. Agora o bloco é um só objeto
               -- ele chega pronto. */
            marcar(bloco, "up");

            /* A primeira dobra nunca espera rolagem. */
            if (indice === 0) {
                revelar(bloco);
            }
        });

        /* ls-defer-paint (content-visibility) fica como recurso opcional e não
           é aplicado em massa: as seções da home têm alturas muito diferentes
           entre si, e a altura estimada faria a barra de rolagem saltar na
           primeira descida — trocaria o espaço branco por um salto. */

        /* Marcação legada, ainda usada em páginas de produto e catálogo. */
        elementos(document.querySelectorAll("[data-scroll-reveal]"))
            .forEach(function (el) {
                marcar(el, "up");
            });
    }

    /* ---------------------------------------------------------------------
       2. Observador de entrada
       --------------------------------------------------------------------- */

    function revelar(el) {
        el.classList.add("is-visible");

        /* Depois da transição o elemento vira conteúdo comum outra vez. */
        window.setTimeout(function () {
            el.classList.add("is-settled");
        }, 900);
    }

    var observador = null;

    if (temObserver) {
        observador = new IntersectionObserver(function (entradas) {
            entradas.forEach(function (entrada) {
                if (!entrada.isIntersecting) return;
                revelar(entrada.target);
                observador.unobserve(entrada.target);
            });
        }, {
            /* Dispara quando o topo do bloco cruza ~88% da altura da janela.
               threshold em 0 de propósito: agora quem anima é a seção
               inteira, e exigir uma fração dela visível faria as seções
               altas só começarem quando já estivessem meio na tela. */
            rootMargin: "0px 0px -12% 0px",
            threshold: 0
        });
    }

    function observarTudo() {
        if (!observador) return;
        elementos(document.querySelectorAll("[data-ls-reveal]:not(.is-visible)"))
            .forEach(function (el) {
                observador.observe(el);
            });
        rede();
    }

    /* Rede de segurança do último bloco.

       O observador ignora os 12% de baixo da janela de propósito, para a
       seção começar a entrar um pouco antes de encostar na borda. Só que
       o último bloco da página fica justamente nessa faixa quando a
       rolagem chega ao fim -- e, como não há mais para onde rolar, ele
       nunca cruzava o gatilho: ficava em opacidade zero para sempre. Era
       o rodapé inteiro sumindo.

       Esta varredura revela qualquer bloco que já esteja de fato na tela.
       Ela percorre só o que ainda não entrou, e se desliga sozinha quando
       não sobra nenhum. Roda quando a rolagem PARA, e não a cada quadro:
       medir os blocos no meio da rolagem do celular era trabalho em todo
       quadro para um caso que só importa com a página parada no fim. */
    var redeAgendada = false;
    var temporizadorRede = 0;

    function redeQuandoParar() {
        window.clearTimeout(temporizadorRede);
        temporizadorRede = window.setTimeout(rede, 140);
    }

    function rede() {
        if (redeAgendada) return;
        redeAgendada = true;

        window.requestAnimationFrame(function () {
            redeAgendada = false;

            var pendentes = elementos(
                document.querySelectorAll("[data-ls-reveal]:not(.is-visible)")
            );

            if (!pendentes.length) {
                window.removeEventListener("scroll", redeQuandoParar);
                window.removeEventListener("resize", redeQuandoParar);
                return;
            }

            var altura = window.innerHeight || document.documentElement.clientHeight;

            pendentes.forEach(function (el) {
                if (el.getBoundingClientRect().top < altura) {
                    revelar(el);
                    if (observador) observador.unobserve(el);
                }
            });
        });
    }

    window.addEventListener("scroll", redeQuandoParar, { passive: true });
    window.addEventListener("resize", redeQuandoParar, { passive: true });

    /* ---------------------------------------------------------------------
       3. Skeleton das imagens
       --------------------------------------------------------------------- */

    /* O brilho só anda na foto que está na tela (ls-reveal.css, parte 7;
       LEIA-ME-V10, seção 188): a de baixo, que ainda nem começou a baixar,
       fica com a cor de espera parada -- sem repintar a cada quadro. */
    var vigiaDoBrilho = null;
    if ("IntersectionObserver" in window) {
        vigiaDoBrilho = new IntersectionObserver(function (entradas) {
            entradas.forEach(function (entrada) {
                entrada.target.classList.toggle("is-na-tela", entrada.isIntersecting);
            });
        });
        document.documentElement.classList.add("ls-skeleton-vigiado");
    }

    function encerrarSkeleton(img, falhou) {
        if (vigiaDoBrilho) vigiaDoBrilho.unobserve(img);
        img.classList.remove("is-na-tela");
        img.classList.remove("ls-img-skeleton");
        img.classList.add(falhou ? "is-failed" : "is-loaded");
    }

    var FORA_DO_SKELETON = "header, .ls-cart-loader, .ls-page-loader";

    function prepararImagem(img) {
        if (img.hasAttribute("data-ls-img")) return;
        if (img.dataset.lsSkipSkeleton === "true") return;
        /* Logo, ícones fixos e overlays precisam aparecer na hora. */
        if (img.closest && img.closest(FORA_DO_SKELETON)) return;

        img.setAttribute("data-ls-img", "");

        /* Imagem que já veio do cache não precisa de brilho nenhum. */
        if (img.complete && img.naturalWidth > 0) {
            img.classList.add("is-loaded");
            return;
        }

        img.classList.add("ls-img-skeleton");
        if (vigiaDoBrilho) vigiaDoBrilho.observe(img);

        img.addEventListener("load", function () {
            encerrarSkeleton(img, false);
        }, { once: true });

        img.addEventListener("error", function () {
            encerrarSkeleton(img, true);
        }, { once: true });
    }

    function prepararImagens(escopo) {
        elementos((escopo || document).querySelectorAll("img"))
            .forEach(prepararImagem);
    }

    /* ---------------------------------------------------------------------
       4. (vago) A barra do topo é só do carregamento
       ---------------------------------------------------------------------
       Existia aqui uma barra que media a posição da rolagem. Ela dividia o
       lugar -- e a aparência -- com a barra de carregamento, então o mesmo
       traço no topo ora contava quanto faltava da página, ora quanto
       faltava para a próxima chegar. Duas contas no mesmo pixel: quem olha
       não tem como saber qual das duas está vendo. A do carregamento ficou
       (ls-page-loader.js); esta saiu.
       --------------------------------------------------------------------- */

    /* ---------------------------------------------------------------------
       5. Conteúdo criado depois (modais, resultados de filtro, etc.)
       --------------------------------------------------------------------- */

    function acompanharNovosNos() {
        if (!("MutationObserver" in window)) return;

        var pendente = false;

        var mo = new MutationObserver(function (mutacoes) {
            for (var i = 0; i < mutacoes.length; i++) {
                if (mutacoes[i].addedNodes.length) {
                    pendente = true;
                    break;
                }
            }

            if (!pendente) return;
            pendente = false;

            window.requestAnimationFrame(function () {
                prepararImagens(document);
            });
        });

        mo.observe(document.body, { childList: true, subtree: true });
    }

    /* ---------------------------------------------------------------------
       6. Início
       --------------------------------------------------------------------- */

    /* O que já está na tela quando a página abre aparece NA HORA, sem a
       entrada: a animação era para o que chega rolando. Antes, a cada
       troca de tela o topo da página nova nascia apagado e levava meio
       segundo para surgir -- parecia que a página ainda estava
       carregando quando já tinha chegado. As duas classes entram juntas,
       antes da primeira pintura: sem transição, nada pisca. */
    function mostrarOQueJaEstaNaTela() {
        var altura = window.innerHeight || document.documentElement.clientHeight;
        elementos(document.querySelectorAll("[data-ls-reveal]:not(.is-settled)"))
            .forEach(function (el) {
                if (el.getBoundingClientRect().top < altura) {
                    el.classList.add("is-visible", "is-settled");
                }
            });
    }

    function iniciar() {
        prepararImagens(document);

        if (temObserver && !semMovimento) {
            prepararBlocos();
            mostrarOQueJaEstaNaTela();
            observarTudo();
        } else {
            root.classList.remove("ls-reveal-on");
        }

        acompanharNovosNos();

        /* Âncora com hash precisa do destino já pintado. */
        if (window.location.hash) {
            var alvo = null;
            try {
                alvo = document.querySelector(window.location.hash);
            } catch (erro) {
                /* hash que não é seletor (o "#p=..." do Monte seu projeto, "#!"): não é âncora */
            }
            if (alvo) {
                var bloco = alvo.closest("[data-ls-reveal]") || alvo;
                bloco.classList.add("is-visible", "is-settled");
                bloco.classList.remove("ls-defer-paint");
            }
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", iniciar, { once: true });
    } else {
        iniciar();
    }
})();
