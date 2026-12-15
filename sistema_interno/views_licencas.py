"""Licenças das máquinas: gerar o serial (ativador) de cada máquina.

Esta tela mora no painel interno e só abre para o SUPERADMINISTRADOR (o
dono), como a dos jogos. Ela lista os JOGOS OFICIAIS da Lazer & Sport (os
da casa, em core/arena.JOGOS -- Dragon Bowling, Super Boxing, Lazer Shot
e companhia), e NÃO os jogos cadastrados no portal.

O jogo na máquina roda 100% OFFLINE. Para montar o APK de uma máquina:

  * pelo GERADOR DE APK (programa de Windows, pasta gerador_apk/): ele
    entra com o login do site, gera o serial, baixa o código do GitHub,
    embute o serial (só o hash), liga a criptografia e monta o APK. É o
    caminho normal e qualquer funcionário com a permissão consegue;
  * ou aqui: só gera o serial (o APK/EXE dessa máquina sai depois pelo
    Gerador, em "Máquina que já existe", com o serial ou o Nº).

O APK NÃO sobe para o site: o ativador já vai embutido nele. Este site é
o CATÁLOGO de qual serial é de qual máquina (e o histórico de quais APKs o
Gerador montou) -- não liga nem derruba nada na rua.

O PRÓPRIO GERADOR SE BAIXA AQUI, COM LOGIN (GeradorBaixarInnerView, no fim
do arquivo): o botão desta tela não aponta para link público nenhum.

A FICHA DE CADA MÁQUINA TAMBÉM É DAQUI (LicencaFichaInnerView): ver tudo,
corrigir o estabelecimento/apelido/observação, o histórico do que o Gerador
montou e excluir. Nada desta tela leva ao admin do Django (LEIA-ME-V10,
seção 171).

JOGO NOVO ENTRA SOZINHO (LEIA-ME-V10, seção 174): o site procura no GitHub
os repositórios com projeto Godot (core/gerador_descoberta.py). Esta tela
mostra os que entraram assim, deixa ocultar/mostrar um deles no Gerador,
trocar o nome que aparece e mandar procurar agora.
"""
from __future__ import annotations

import logging
import re

from django.contrib import messages
from django.db import DatabaseError, transaction
from django.conf import settings
from django.core.paginator import Paginator
from django.db.models import Count, Max, OuterRef, Q, Subquery
from django.http import HttpResponseRedirect
from django.shortcuts import redirect, render
from django.urls import reverse
from django.views import View

from core import arena, gerador_apk, gerador_descoberta
from core.models import ApkGerado, Estabelecimentos, JogoDescoberto, LicencaMaquina
from core.objetos_3d import tabela_pronta

from .templatetags.interno_extras import estatico
from .utils import ErroDeFormulario, exigir_confirmacao_exclusao
from .views import SESSAO_QUER_O_GERADOR, SuperusuarioInternoRequiredMixin

log = logging.getLogger(__name__)


def estabelecimento_pelo_nome(nome: str):
    """O estabelecimento com esse nome (sem diferenciar maiúsculas); cria se não existe.

    Nome vazio devolve None ("sem estabelecimento"). É o mesmo jeito na hora
    de gerar o serial e na ficha: o nome se DIGITA, com a lista sugerindo.
    """
    nome = (nome or "").strip()[:180]
    if not nome:
        return None
    estab = Estabelecimentos.objects.filter(nome_estabelecimento__iexact=nome).first()
    if estab is None:
        estab = Estabelecimentos.objects.create(nome_estabelecimento=nome)
    return estab


def _tamanho_legivel(n) -> str:
    """Bytes em MB/GB, como aparece no Windows (vírgula decimal)."""
    if not n:
        return ""
    mb = n / (1024 * 1024)
    if mb >= 1024:
        return f"{mb / 1024:.2f} GB".replace(".", ",")
    return f"{mb:.1f} MB".replace(".", ",")


def _e_windows(variante_id: str) -> bool:
    """A montagem é um EXE (Windows)? Senão é APK (TV Box)."""
    variante = gerador_apk.variante_por_id(variante_id or "", incluir_ocultos=True)
    if variante:
        return variante.get("plataforma") == "windows"
    return "windows" in (variante_id or "")


def _nome_da_variante(variante_id: str) -> str:
    """O nome da montagem (fixa ou de jogo que entrou pelo GitHub, mesmo oculto); "" se o site não a conhece mais."""
    return (gerador_apk.variante_por_id(variante_id or "", incluir_ocultos=True) or {}).get("nome", "")


_MOTOR_LEGIVEL = {"3.6": "Godot 3.6", "4.6.1": "Godot 4.6"}
_PLATAFORMA_LEGIVEL = {"android": "TV Box (APK)", "windows": "Windows (EXE)"}


def _ha_quanto_tempo(quando) -> str:
    """"agora há pouco", "há 12 min", "há 3 h"... para a última procura no GitHub."""
    from django.utils import timezone
    from django.utils.dateparse import parse_datetime

    momento = parse_datetime(quando) if isinstance(quando, str) and quando else None
    if momento is None:
        return ""
    minutos = int((timezone.now() - momento).total_seconds() // 60)
    if minutos < 1:
        return "agora há pouco"
    if minutos < 60:
        return f"há {minutos} min"
    horas = minutos // 60
    if horas < 24:
        return f"há {horas} h"
    return f"em {timezone.localtime(momento):%d/%m às %H:%M}"


def jogos_que_entraram_sozinhos(contagem: dict) -> list:
    """Os jogos descobertos no GitHub, como o bloco da tela os mostra (os ocultos também)."""
    jogos = []
    for j in gerador_apk.descobertos(incluir_ocultos=True):
        if not j["e_jogo"]:
            estado, estado_classe = "O repositório não tem mais projeto Godot", "alerta"
        elif j["oculto"]:
            estado, estado_classe = "Oculto: não aparece no Gerador", "espera"
        elif not j["variantes"]:
            estado, estado_classe = "O Gerador não monta", "alerta"
        else:
            estado, estado_classe = "No Gerador", "ok"
        jogos.append({
            "slug": j["slug"],
            "titulo": j["titulo"],
            "cor": j["cor"],
            "repo": j["repo"],
            "motor": _MOTOR_LEGIVEL.get(j["motor"], ""),
            "plataformas": [_PLATAFORMA_LEGIVEL.get(v["plataforma"], v["plataforma"]) for v in j["variantes"]],
            "sem_preset": any(not v["preset"] for v in j["variantes"]),
            "sem_montagem": j["sem_montagem"] if j["e_jogo"] and not j["variantes"] else "",
            "oculto": j["oculto"],
            "e_jogo": j["e_jogo"],
            "estado": estado,
            "estado_classe": estado_classe,
            "n_licencas": contagem.get(j["slug"], 0),
        })
    return jogos


def texto_da_procura() -> dict:
    """O que a tela diz da última procura no GitHub feita por este servidor."""
    if not gerador_descoberta.donos():
        return {"ligada": False, "texto": "A procura está desligada neste servidor.", "erro": ""}
    estado = gerador_descoberta.estado_da_procura()
    quando = _ha_quanto_tempo(estado.get("quando"))
    if not estado or not quando:
        return {"ligada": True, "erro": "",
                "texto": "O site procura sozinho, de dez em dez minutos, quando o Gerador pede a lista de jogos."}
    if not estado.get("ok"):
        return {"ligada": True, "texto": f"A última procura ({quando}) não deu certo.", "erro": estado.get("erro") or ""}
    texto = f"Última procura {quando}"
    novos = estado.get("novos") or []
    if novos:
        texto += f": entrou {', '.join(novos)}" if len(novos) == 1 else f": entraram {', '.join(novos)}"
    else:
        texto += ": nenhum jogo novo"
    if estado.get("faltam"):
        texto += f" (ainda faltam {estado['faltam']} repositórios para olhar; a próxima procura continua)"
    return {"ligada": True, "texto": texto + ".", "erro": estado.get("erro") or ""}


def links_do_gerador() -> dict:
    """De onde o botão “Baixar o Gerador” baixa: daqui mesmo, com login.

    GERADOR_APP_URL preenchida é a saída de emergência (um endereço fixo,
    sem passar pelo painel); aí não há .zip separado para oferecer.
    """
    fixo = (getattr(settings, "GERADOR_APP_URL", "") or "").strip()
    if fixo:
        return {"link_gerador": fixo, "link_gerador_zip": "", "gerador_protegido": False}
    return {
        "link_gerador": reverse("gerador_baixar_inner"),
        "link_gerador_zip": reverse("gerador_baixar_zip_inner"),
        "gerador_protegido": True,
    }


_NUMERO = re.compile(r"^(?:n[º°o.]?|#)?\s*(\d{1,9})$", re.IGNORECASE)


class LicencasInnerView(SuperusuarioInternoRequiredMixin, View):
    """Lista os jogos OFICIAIS da casa, gera seriais e mostra as máquinas."""

    rota_padrao = "licencas_inner"
    template_name = "licencas_inner.html"

    def _jogos_oficiais(self, contagem):
        """Os jogos em que dá para gerar serial, com a arte e quantos seriais já saíram.

        Os da casa (core/arena.JOGOS), os extras do Gerador (ainda fora do
        site público) e os que entraram sozinhos pelo GitHub e aparecem no
        Gerador -- os mesmos que o Gerador mostra.
        """
        jogos = []
        for jogo in arena.JOGOS:
            jogos.append({
                "slug": jogo["slug"],
                "titulo": jogo["titulo"],
                "maquina": jogo["maquina"],
                "chamada": jogo.get("chamada", ""),
                "cor": jogo.get("cor") or "#ff6b1a",
                "capa": estatico(jogo["capa"]) if jogo.get("capa") else "",
                "n_licencas": contagem.get(jogo["slug"], 0),
            })
        outros = [j for j in gerador_apk.EXTRAS if j["slug"] not in arena.JOGOS_POR_SLUG] + gerador_apk.descobertos()
        for jogo in outros:
            jogos.append({
                "slug": jogo["slug"],
                "titulo": jogo["titulo"],
                "maquina": jogo.get("maquina", ""),
                "chamada": "",
                "cor": jogo.get("cor") or "#ff6b1a",
                "capa": "",
                "n_licencas": contagem.get(jogo["slug"], 0),
            })
        return jogos

    #: Máquinas por página: múltiplo de 12, para a última fileira de uma
    #: página que continua nunca sair pela metade (4, 3, 2 ou 1 por fileira).
    POR_PAGINA = 24

    def get(self, request):
        # Antes do migrate a tela explica em vez de cair (como a de jogos).
        if not tabela_pronta(LicencaMaquina):
            return render(request, self.template_name, {"tabela_ausente": True})
        q = (request.GET.get("q") or "").strip()[:60]
        filtro_apk = request.GET.get("apk") or ""
        if filtro_apk not in ("com", "sem"):
            filtro_apk = ""
        try:
            contagem = dict(
                LicencaMaquina.objects.values_list("jogo_slug")
                .annotate(n=Count("id"))
                .values_list("jogo_slug", "n")
            )
            # Os números de cima numa consulta só (o banco está longe).
            resumo = LicencaMaquina.objects.aggregate(
                total=Count("id"),
                com_apk=Count("id", filter=Q(apks__isnull=False), distinct=True),
                estab=Count("estabelecimento", distinct=True),
                maior_numero=Max("numero_maquina"),
            )
            # O último APK que o Gerador montou para cada máquina (data e se
            # saiu criptografado), na mesma consulta da lista.
            ultimo = ApkGerado.objects.filter(licenca=OuterRef("pk")).order_by("-criado")
            qs = (
                LicencaMaquina.objects.select_related("estabelecimento")
                .annotate(
                    ultimo_apk=Subquery(ultimo.values("criado")[:1]),
                    ultimo_apk_cripto=Subquery(ultimo.values("criptografado")[:1]),
                    ultimo_apk_variante=Subquery(ultimo.values("variante")[:1]),
                )
                .order_by("-criacao", "-id")
            )
            if q:
                # "7", "0007", "Nº 7", "N0007" ou "#7" acham SÓ a máquina Nº 0007
                # (senão "7" pegaria todo serial que tem um 7 no meio)
                numero = _NUMERO.match(q)
                if numero:
                    qs = qs.filter(numero_maquina=int(numero.group(1)))
                else:
                    qs = qs.filter(Q(serial__icontains=q) | Q(apelido__icontains=q)
                                   | Q(estabelecimento__nome_estabelecimento__icontains=q)
                                   | Q(jogo_slug__icontains=q))
            if filtro_apk == "com":
                qs = qs.filter(ultimo_apk__isnull=False)
            elif filtro_apk == "sem":
                qs = qs.filter(ultimo_apk__isnull=True)
            pagina = Paginator(qs, self.POR_PAGINA).get_page(request.GET.get("pagina"))
            licencas = list(pagina.object_list)
            estabelecimentos = list(
                Estabelecimentos.objects.order_by("nome_estabelecimento")
                .values_list("nome_estabelecimento", flat=True)[:500]
            )
        except DatabaseError:
            # deploy antes do migrate (a coluna ainda não existe)
            return render(request, self.template_name, {"tabela_ausente": True})

        for lic in licencas:
            # a ficha é uma tela DESTE painel (antes abria o admin do Django)
            lic.ficha_url = reverse("licenca_ficha_inner", args=[lic.pk])
            lic.variante_nome = _nome_da_variante(lic.ultimo_apk_variante)
            lic.ultimo_e_exe = _e_windows(lic.ultimo_apk_variante)

        jogos = self._jogos_oficiais(contagem)
        total = resumo["total"] or 0
        com_apk = resumo["com_apk"] or 0
        return render(request, self.template_name, {
            "jogos": jogos,
            "licencas": licencas,
            "pagina": pagina,
            "q": q,
            "filtro_apk": filtro_apk,
            "filtrando": bool(q or filtro_apk),
            "estabelecimentos": estabelecimentos,
            "total": total,
            "com_apk": com_apk,
            "sem_apk": total - com_apk,
            "jogos_com_serial": sum(1 for j in jogos if j["n_licencas"]),
            "estab_atendidos": resumo["estab"] or 0,
            "proximo_numero": (resumo["maior_numero"] or 0) + 1,
            "descobertos": jogos_que_entraram_sozinhos(contagem),
            "procura": texto_da_procura(),
            **links_do_gerador(),
        })

    #: O bloco dos jogos que entraram sozinhos: para lá que a tela volta depois de mexer nele.
    ANCORA_DOS_NOVOS = "#jogos-novos"

    def _voltar_aos_novos(self):
        return HttpResponseRedirect(reverse("licencas_inner") + self.ANCORA_DOS_NOVOS)

    def _procurar_agora(self, request):
        """O botão "Procurar agora": manda o site olhar o GitHub já."""
        if not gerador_descoberta.donos():
            messages.error(request, "A procura de jogos novos está desligada neste servidor (GERADOR_GITHUB_DONOS).")
            return self._voltar_aos_novos()
        estado = gerador_descoberta.procurar_se_preciso(forcar=True)
        if estado is None:
            messages.info(request, "O site acabou de procurar. Espere meio minuto e tente de novo.")
        elif not estado.get("ok"):
            messages.error(request, f"Não deu para procurar no GitHub agora. {estado.get('erro') or ''}".strip())
        elif estado.get("novos"):
            nomes = ", ".join(estado["novos"])
            messages.success(request, f"Jogo novo no Gerador: {nomes}." if len(estado["novos"]) == 1
                             else f"Jogos novos no Gerador: {nomes}.")
        else:
            resto = ""
            if estado.get("faltam"):
                resto = f" Ainda faltam {estado['faltam']} repositórios para olhar: procure de novo daqui a pouco."
            messages.success(request, "Procurei no GitHub: nenhum jogo novo." + resto)
        return self._voltar_aos_novos()

    def _mexer_no_descoberto(self, request, acao):
        """Ocultar, mostrar ou trocar o nome de um jogo que entrou sozinho."""
        slug = (request.POST.get("slug") or "").strip()
        jogo = JogoDescoberto.objects.filter(slug=slug).first() if slug else None
        if jogo is None:
            messages.error(request, "Esse jogo não está mais na lista dos que entraram pelo GitHub.")
            return self._voltar_aos_novos()
        if acao == "renomear":
            titulo = " ".join((request.POST.get("titulo") or "").split())[:120]
            if not titulo:
                messages.error(request, "Escreva o nome do jogo.")
            elif titulo != jogo.titulo:
                antigo, jogo.titulo = jogo.titulo, titulo
                jogo.save(update_fields=["titulo"])
                messages.success(request, f"“{antigo}” agora aparece como “{titulo}” no Gerador e nas licenças.")
            return self._voltar_aos_novos()
        jogo.oculto = acao == "ocultar"
        jogo.save(update_fields=["oculto"])
        if jogo.oculto:
            messages.success(request, f"“{jogo.titulo}” não aparece mais no Gerador. "
                                      "As máquinas que já têm serial dele continuam no catálogo.")
        else:
            messages.success(request, f"“{jogo.titulo}” voltou a aparecer no Gerador.")
        return self._voltar_aos_novos()

    def post(self, request):
        acao = request.POST.get("acao")
        if acao == "procurar":
            return self._procurar_agora(request)
        if acao in ("ocultar", "mostrar", "renomear"):
            return self._mexer_no_descoberto(request, acao)
        if acao != "gerar":
            return redirect("licencas_inner")

        slug = (request.POST.get("jogo") or "").strip()
        jogo = {"titulo": gerador_apk.titulo_do_jogo(slug)} if gerador_apk.jogo_existe(slug) else None
        if not jogo:
            messages.error(request, "Escolha um jogo oficial da Lazer & Sport.")
            return redirect("licencas_inner")

        try:
            quantidade = int(request.POST.get("quantidade") or 1)
        except (TypeError, ValueError):
            quantidade = 1
        quantidade = max(1, min(500, quantidade))

        # O estabelecimento é DIGITADO pelo nome: reaproveita um com o mesmo
        # nome (sem diferenciar maiúsculas) ou cria um novo na hora.
        estab = estabelecimento_pelo_nome(request.POST.get("estabelecimento_nome"))

        apelido = (request.POST.get("apelido") or "").strip()[:80]

        criadas = LicencaMaquina.criar_varias(
            quantidade=quantidade, jogo_slug=slug, estabelecimento=estab,
        )
        # Apelido (identificação da máquina): um só quando é 1; numerado quando são vários.
        if apelido and criadas:
            if len(criadas) == 1:
                criadas[0].apelido = apelido[:80]
            else:
                for i, lic in enumerate(criadas, 1):
                    lic.apelido = f"{apelido} #{i}"[:80]
            LicencaMaquina.objects.bulk_update(criadas, ["apelido"])

        onde = f" ({estab.nome_estabelecimento})" if estab else ""
        if len(criadas) == 1:
            lic = criadas[0]
            messages.success(
                request,
                f"Máquina Nº {lic.numero_maquina:04d} — serial de “{jogo['titulo']}”"
                f"{onde}: {lic.serial}. Escreva o Nº {lic.numero_maquina:04d} dentro da máquina.",
            )
        else:
            n1 = criadas[0].numero_maquina
            n2 = criadas[-1].numero_maquina
            messages.success(
                request,
                f"{len(criadas)} seriais gerados para “{jogo['titulo']}”{onde} — "
                f"máquinas Nº {n1:04d} a {n2:04d}.",
            )
        return redirect("licencas_inner")


class LicencaFichaInnerView(SuperusuarioInternoRequiredMixin, View):
    """A ficha de UMA máquina, dentro do painel (LEIA-ME-V10, seção 171).

    O link "Ficha" de cada máquina abria o admin do Django. Agora é esta
    tela: o que identifica a máquina (Nº, serial, jogo), o que se corrige à
    mão (estabelecimento, apelido, observação), o histórico do que o Gerador
    montou para ela e a exclusão.

    O que NÃO tem aqui, de propósito: os botões "liberado", "prazo" e
    "ativo" do admin. Os jogos da casa rodam 100% offline e nunca consultam
    o site, então esses botões não ligam nem desligam máquina nenhuma --
    oferecê-los aqui seria prometer um controle que não existe. O Nº e o
    serial também não se editam: estão escritos dentro da máquina. Se a
    máquina tem algum dado do uso antigo (validação online, APK enviado à
    mão), a ficha mostra, só para leitura.
    """

    template_name = "licenca_ficha_inner.html"
    #: Montagens mostradas (as mais novas). Uma máquina costuma ter poucas;
    #: o teto é só para a página não crescer sem fim.
    HISTORICO = 60

    @staticmethod
    def _maquina(pk):
        return (LicencaMaquina.objects.select_related("estabelecimento", "jogo")
                .filter(pk=pk).first())

    @staticmethod
    def _rotulo(lic) -> str:
        return f"Nº {lic.numero_maquina:04d}" if lic.numero_maquina else lic.serial

    @staticmethod
    def _sumiu(request):
        messages.error(request, "Essa máquina não está mais no catálogo.")
        return redirect("licencas_inner")

    def get(self, request, pk):
        try:
            lic = self._maquina(pk)
            if lic is None:
                return self._sumiu(request)
            montagens = list(
                lic.apks.select_related("usuario").order_by("-criado", "-id")[: self.HISTORICO + 1]
            )
            ha_mais = len(montagens) > self.HISTORICO
            montagens = montagens[: self.HISTORICO]
            n_montagens = lic.apks.count() if ha_mais else len(montagens)
            maior = LicencaMaquina.objects.aggregate(m=Max("numero_maquina"))["m"]
            estabelecimentos = list(
                Estabelecimentos.objects.order_by("nome_estabelecimento")
                .values_list("nome_estabelecimento", flat=True)[:500]
            )
        except DatabaseError:
            # deploy antes do migrate: a tela da lista explica
            return redirect("licencas_inner")

        for m in montagens:
            m.variante_nome = _nome_da_variante(m.variante) or m.variante
            m.e_exe = _e_windows(m.variante)
            m.commit_curto = (m.commit or "")[:7]
            m.quem = m.usuario.get_username() if m.usuario_id else ""
            m.tamanho_legivel = _tamanho_legivel(m.tamanho)

        jogo = (arena.JOGOS_POR_SLUG.get(lic.jogo_slug)
                or next((j for j in gerador_apk.descobertos(incluir_ocultos=True) if j["slug"] == lic.jogo_slug), None)
                or {})
        rotulo = self._rotulo(lic)
        e_a_ultima = bool(lic.numero_maquina and lic.numero_maquina == maior)

        # O que a janela de confirmação diz antes de excluir: o que some e o
        # que NÃO acontece (a máquina na rua não desliga).
        texto_excluir = "Tira a máquina do catálogo do site"
        if n_montagens:
            texto_excluir += (
                f" e apaga o registro de {n_montagens} "
                f"montage{'m' if n_montagens == 1 else 'ns'} do Gerador"
            )
        texto_excluir += ". Não desliga a máquina na rua: o jogo roda offline."
        if e_a_ultima:
            texto_excluir += f" Como ela é a de Nº mais alto, o próximo serial gerado recebe o {rotulo} de novo."

        return render(request, self.template_name, {
            "lic": lic,
            "rotulo": rotulo,
            "jogo_cor": jogo.get("cor") or "",
            "jogo_capa": estatico(jogo["capa"]) if jogo.get("capa") else "",
            "jogo_maquina": jogo.get("maquina") or "",
            "montagens": montagens,
            "n_montagens": n_montagens,
            "ha_mais_montagens": ha_mais,
            "ultima": montagens[0] if montagens else None,
            "estabelecimentos": estabelecimentos,
            "uso_antigo": bool(lic.device or lic.ativada_em or lic.ultimo_contato or lic.apk),
            "texto_excluir": texto_excluir,
        })

    def post(self, request, pk):
        lic = self._maquina(pk)
        if lic is None:
            return self._sumiu(request)
        acao = request.POST.get("acao")
        if acao == "salvar":
            return self._salvar(request, lic)
        if acao == "excluir":
            return self._excluir(request, lic)
        return redirect("licenca_ficha_inner", pk=lic.pk)

    def _salvar(self, request, lic):
        lic.apelido = (request.POST.get("apelido") or "").strip()[:80]
        lic.estabelecimento = estabelecimento_pelo_nome(request.POST.get("estabelecimento_nome"))
        lic.observacao = (request.POST.get("observacao") or "").strip()[:4000]
        lic.save(update_fields=["apelido", "estabelecimento", "observacao", "atualizado"])
        messages.success(request, f"Ficha da máquina {self._rotulo(lic)} salva.")
        return redirect("licenca_ficha_inner", pk=lic.pk)

    def _excluir(self, request, lic):
        try:
            # a janela de confirmação manda a palavra; um POST feito à mão, não
            exigir_confirmacao_exclusao(request)
        except ErroDeFormulario as erro:
            messages.error(request, str(erro))
            return redirect("licenca_ficha_inner", pk=lic.pk)

        rotulo, serial = self._rotulo(lic), lic.serial
        n_montagens = lic.apks.count()
        apk_antigo = lic.apk if lic.apk else None  # o enviado à mão, do uso antigo
        lic.delete()

        if apk_antigo is not None:
            def apagar_depois():  # melhor esforço, e só depois de o registro sair de verdade
                try:
                    apk_antigo.storage.delete(apk_antigo.name)
                except Exception as erro:  # noqa: BLE001
                    log.warning("APK antigo da máquina %s não apagado: %r", serial, erro)

            transaction.on_commit(apagar_depois)

        log.warning(
            "máquina %s (serial %s) EXCLUÍDA do catálogo por %s; montagens registradas que foram junto: %d",
            rotulo, serial, request.user.get_username(), n_montagens,
        )
        junto = ""
        if n_montagens:
            junto = f", com {n_montagens} registro{'' if n_montagens == 1 else 's'} de montagem"
        messages.success(request, f"Máquina {rotulo} ({serial}) saiu do catálogo{junto}.")
        return redirect("licencas_inner")


class GeradorBaixarInnerView(SuperusuarioInternoRequiredMixin, View):
    """Entrega o GERADOR (o programa de Windows) só para o superadministrador logado.

    É a "pasta com senha" do Gerador. O arquivo NÃO mora neste repositório
    (o que está no repositório do site qualquer um com acesso ao código
    baixa, sem senha): ele mora na release do app-generator, que pode ser
    privada. A senha é o login do painel: esta view só roda no subdomínio
    interno e só para o superadministrador (os mixins barram o resto antes
    de chegar aqui). Passou, o site pede ao GitHub -- com o token que só o
    servidor tem -- um link que vale poucos minutos e manda o navegador
    para ele. O link público fixo deixa de existir.
    """

    def dispatch(self, request, *args, **kwargs):
        # Quem veio do aviso "baixe a versão nova" do Gerador pode não
        # estar logado no painel neste navegador: o login devolve a pessoa
        # para a tela das licenças (onde está o botão) em vez da home.
        if getattr(request, "is_interno", False) and not request.user.is_authenticated:
            request.session[SESSAO_QUER_O_GERADOR] = True
        return super().dispatch(request, *args, **kwargs)

    def get(self, request, arquivo="exe"):
        try:
            link = gerador_apk.link_do_app(arquivo)
        except gerador_apk.ErroFonte as exc:
            log.warning("Download do Gerador (%s) falhou para %s: %s", arquivo, request.user.get_username(), exc)
            messages.error(request, f"Não deu para baixar o Gerador agora. {exc}")
            return redirect("licencas_inner")
        resposta = HttpResponseRedirect(link["url"])
        # O link é temporário e leva a autorização dentro: nada de guardar
        # em cache nem de mandá-lo adiante como "de onde vim".
        resposta["Cache-Control"] = "no-store"
        resposta["Referrer-Policy"] = "no-referrer"
        return resposta
