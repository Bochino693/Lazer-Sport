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
"""
from __future__ import annotations

import logging
import re

from django.contrib import messages
from django.db import DatabaseError
from django.conf import settings
from django.core.paginator import Paginator
from django.db.models import Count, Max, OuterRef, Q, Subquery
from django.http import HttpResponseRedirect
from django.shortcuts import redirect, render
from django.urls import reverse
from django.views import View

from core import arena, gerador_apk
from core.models import ApkGerado, Estabelecimentos, LicencaMaquina
from core.objetos_3d import tabela_pronta

from .templatetags.interno_extras import estatico
from .views import SESSAO_QUER_O_GERADOR, SuperusuarioInternoRequiredMixin

log = logging.getLogger(__name__)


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
        """Os 9 jogos da casa (core/arena.JOGOS) com a arte e quantos seriais já saíram."""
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

        ficha = reverse("admin:core_licencamaquina_changelist", urlconf=settings.ROOT_URLCONF)
        for lic in licencas:
            lic.ficha_url = f"{ficha}{lic.pk}/change/"
            lic.variante_nome = gerador_apk.VARIANTES_POR_ID.get(lic.ultimo_apk_variante or "", {}).get("nome", "")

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
            **links_do_gerador(),
            "lista_admin": ficha,
        })

    def post(self, request):
        if request.POST.get("acao") != "gerar":
            return redirect("licencas_inner")

        slug = (request.POST.get("jogo") or "").strip()
        jogo = arena.JOGOS_POR_SLUG.get(slug)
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
        estab = None
        estab_nome = (request.POST.get("estabelecimento_nome") or "").strip()
        if estab_nome:
            estab = (Estabelecimentos.objects
                     .filter(nome_estabelecimento__iexact=estab_nome).first())
            if estab is None:
                estab = Estabelecimentos.objects.create(nome_estabelecimento=estab_nome[:180])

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
