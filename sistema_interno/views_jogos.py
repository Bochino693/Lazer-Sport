"""Os jogos que a equipe sobe pelo painel interno (`JogoCadastrado`).

POR QUE AQUI, SE O /system/ JÁ TEM A TELA. O /system/ é o admin genérico
do Django: serve, mas é outro aplicativo, com outra cara, e qualquer
conta de equipe com `is_staff` chega perto dele. Esta tela mora no painel
que a equipe já usa e só abre para o SUPERADMINISTRADOR -- o cadastro de
um jogo é o que decide o que roda dentro do site, então fica com quem
responde pelo site.

O QUE SE PROTEGE AQUI (além da permissão):

* o arquivo .html é lido antes de guardar: tem de ser texto, com cara de
  página, sem byte nulo e dentro do tamanho; o .apk tem de ser um ZIP de
  verdade (todo APK é), não um executável renomeado;
* a capa e a imagem grande passam pelo Pillow (ImageField) e têm teto de
  tamanho; o endereço hospedado tem de ser https (regra do modelo);
* excluir exige a palavra de confirmação, como o resto do painel, e
  apaga também os arquivos guardados;
* tudo o que muda fica no log com quem fez (`sistema_interno.jogos`).

O jogo em si roda na página pública num quadro isolado (iframe com
sandbox): mesmo um .html malicioso não lê cookie, sessão nem a página.
"""

from __future__ import annotations

import logging
import tempfile

from django import forms
from django.conf import settings
from django.core.files.uploadedfile import UploadedFile
from django.db import transaction
from django.db.models import Prefetch, Q
from django.core.files import File
from django.http import FileResponse, HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, render
from django.urls import reverse
from django.views import View

from core import arena, capas_geradas, emulador_envio as envio, jogos_apk
from core import jogos_emulador as emu
from core.jogos_pc import CAMINHO_PARA_O_SITE, MOTORES
from core.models import ArquivoEmulador, JogoCadastrado
from core.objetos_3d import tabela_pronta
from sistema_interno.templatetags.interno_extras import estatico

from .utils import ErroDeFormulario, endereco_do_site, exigir_confirmacao_exclusao
from .views import RespostaJSONMixin, SuperusuarioInternoRequiredMixin

log = logging.getLogger("sistema_interno.jogos")

MB = 1024 * 1024


def _limite_de_arquivo_grande():
    """Teto do APK e da versão para computador, em bytes (JOGOS_ARQUIVO_MAX_MB, padrão 200).

    O armazenamento também tem o seu teto por arquivo (o Cloudinary, conforme
    o plano): o que passar daqui mas não de lá volta com aviso para usar o link.
    """
    from django.conf import settings

    try:
        proprio = max(1, int(getattr(settings, "JOGOS_ARQUIVO_MAX_MB", 200))) * MB
    except (TypeError, ValueError):
        proprio = 200 * MB
    # com o limite do armazenamento informado (JOGOS_ARMAZENAMENTO_LIMITE_MB), o
    # painel avisa antes de enviar -- em vez de o Cloudinary recusar no fim
    bruto = str(getattr(settings, "JOGOS_ARMAZENAMENTO_LIMITE_MB", "") or "").strip()
    try:
        return min(proprio, max(1, int(bruto)) * MB) if bruto else proprio
    except ValueError:
        return proprio


#: Teto de cada arquivo. O .html de 15 MB repete a regra do modelo; o APK
#: e a versão para computador são maiores porque levam o jogo inteiro.
LIMITES = {
    "capa": 4 * MB,
    "poster": 6 * MB,
    "arquivo_html": 15 * MB,
    "apk": None,        # _limite_de_arquivo_grande()
    "versao_pc": None,  # _limite_de_arquivo_grande()
}

#: O que um .html de jogo precisa ter em algum lugar dos primeiros bytes.
MARCAS_DE_HTML = ("<!doctype", "<html", "<head", "<body", "<script", "<canvas")


def _tamanho_legivel(bytes_):
    """43 KB, 6,4 MB, 120 MB: o APK de um jogo HTML5 pequeno não vira "0 MB"."""
    if bytes_ < MB:
        return f"{max(1, round(bytes_ / 1024))} KB"
    if bytes_ < 10 * MB and bytes_ % MB:
        return f"{bytes_ / MB:.1f} MB".replace(".", ",")
    return f"{bytes_ / MB:.0f} MB"


class JogoForm(forms.ModelForm):
    """O formulário da janela: os campos do modelo e a inspeção dos arquivos."""

    class Meta:
        model = JogoCadastrado
        fields = [
            "nome", "slug", "chamada", "descricao", "comandos", "cor", "ordem", "ativo",
            "capa", "poster", "endereco", "arquivo_html", "proporcao", "apk", "liberar_download",
            "versao_pc", "versao_pc_link", "sistema", "categoria", "feito_pela_lazer", "destaque", "particular", "acoes",
            "capa_semente",
        ]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # a capa enviada é opcional (seção 166): sem ela, o jogo usa a capa ilustrada da casa
        self.fields["capa"].required = False
        self.fields["capa"].widget.is_required = False  # e o "capa-clear" (tirar a enviada) passa a valer
        self.fields["capa_semente"].required = False

    def _get_validation_exclusions(self):
        # a capa vazia (nunca enviada ou tirada com "capa-clear") é válida: o modelo ainda a marca como
        # obrigatória, mas desde a seção 166 o jogo sem capa enviada usa a ilustrada
        exclusoes = super()._get_validation_exclusions()
        exclusoes.add("capa")
        return exclusoes

    def clean_capa_semente(self):
        return self.cleaned_data.get("capa_semente") or 0

    def _conferir_tamanho(self, campo):
        arquivo = self.cleaned_data.get(campo)
        limite = LIMITES[campo] or _limite_de_arquivo_grande()
        if isinstance(arquivo, UploadedFile) and arquivo.size > limite:
            raise forms.ValidationError(
                f"Esse arquivo tem {_tamanho_legivel(arquivo.size)}; o limite é {_tamanho_legivel(limite)}."
                + (" Para um build maior, use o campo do link." if campo == "versao_pc" else "")
            )
        return arquivo

    def clean_sistema(self):
        sistema = self.cleaned_data.get("sistema") or ""
        # o jogo particular (só a equipe vê) usa qualquer console reconhecido
        particular = str(self.data.get("particular", "")).strip().lower() in ("on", "true", "1")
        if sistema not in ("", JogoCadastrado.AUTOMATICO) and sistema not in emu.sistemas_para(particular):
            nucleo = emu.SISTEMAS[sistema]
            raise forms.ValidationError(
                f"{nucleo.nome}: o emulador ({nucleo.nucleo}) tem licença {nucleo.licenca}; no site aberto, "
                "só liga com a permissão dos autores (veja o LEIA-ME). Para jogar sem publicar, marque "
                "\"Particular (só a equipe)\"."
            )
        return sistema

    def clean_capa(self):
        return self._conferir_tamanho("capa")

    def clean_poster(self):
        return self._conferir_tamanho("poster")

    def clean_arquivo_html(self):
        arquivo = self._conferir_tamanho("arquivo_html")
        if not isinstance(arquivo, UploadedFile):
            return arquivo
        if not arquivo.name.lower().endswith((".html", ".htm")):
            raise forms.ValidationError("Envie um arquivo .html.")
        arquivo.seek(0)
        inicio = arquivo.read(8192)
        arquivo.seek(0)
        if b"\x00" in inicio:
            raise forms.ValidationError("Esse arquivo não é uma página: tem conteúdo binário.")
        try:
            texto = inicio.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise forms.ValidationError("O .html precisa estar em UTF-8.") from exc
        if not any(marca in texto.lower() for marca in MARCAS_DE_HTML):
            raise forms.ValidationError(
                "Esse arquivo não parece uma página de jogo (não tem <html>, <script> nem <canvas>)."
            )
        return arquivo

    def clean_apk(self):
        """O APK: um ZIP com o AndroidManifest.xml (não só "começa com PK"), e o motor reconhecido."""
        from core import jogos_apk

        arquivo = self._conferir_tamanho("apk")
        if not isinstance(arquivo, UploadedFile):
            return arquivo
        if not arquivo.name.lower().endswith(".apk"):
            raise forms.ValidationError("O arquivo de download precisa ser um .apk.")
        try:
            self.apk_reconhecido, _ = jogos_apk.conferir(arquivo)
        except jogos_apk.ApkInvalido as exc:
            raise forms.ValidationError(str(exc)) from exc
        return arquivo

    def clean_versao_pc(self):
        """O .exe ou o .zip do jogo: conferido por dentro, e o motor reconhecido."""
        from core import jogos_pc

        arquivo = self._conferir_tamanho("versao_pc")
        if not isinstance(arquivo, UploadedFile):
            return arquivo
        try:
            self.motor_reconhecido = jogos_pc.conferir(arquivo)
        except jogos_pc.ArquivoInvalido as exc:
            raise forms.ValidationError(str(exc)) from exc
        return arquivo

    def save(self, commit=True):
        jogo = super().save(commit=False)
        motor = getattr(self, "motor_reconhecido", None)
        if motor:
            jogo.motor = motor
        elif not jogo.versao_pc:
            jogo.motor = ""
        apk_motor = getattr(self, "apk_reconhecido", None)
        if apk_motor:
            jogo.apk_motor = apk_motor
        elif not jogo.apk:
            jogo.apk_motor = ""
        if commit:
            jogo.save()
        return jogo

    def primeiro_erro(self):
        """Uma frase só para a tarja do modal: o campo e o motivo."""
        for campo, erros in self.errors.items():
            rotulo = self.fields[campo].label if campo in self.fields else ""
            texto = str(erros[0])
            return f"{rotulo}: {texto}" if rotulo else texto
        return "Confira os campos e tente de novo."


class JogosInnerView(RespostaJSONMixin, SuperusuarioInternoRequiredMixin, View):
    """Lista, cria, edita, liga/desliga e exclui jogos cadastrados."""

    rota_padrao = "jogos_inner"
    template_name = "jogos_inner.html"
    #: a prévia da capa só desenha (não grava nada): sem transação
    ACOES_SEM_TRANSACAO = ("capa_previa",)

    def get(self, request):
        if not tabela_pronta(JogoCadastrado):
            # deploy antes do migrate: a tela explica em vez de cair
            return render(request, self.template_name, {"tabela_ausente": True, "jogos": [], "busca": ""})

        busca = (request.GET.get("q") or "").strip()
        jogos = JogoCadastrado.objects.order_by("ordem", "nome")
        emulador_pronto = tabela_pronta(ArquivoEmulador)
        if emulador_pronto:
            jogos = jogos.prefetch_related(Prefetch("arquivos_emulador", queryset=ArquivoEmulador.objects.order_by("ordem", "id")))
        if busca:
            jogos = jogos.filter(Q(nome__icontains=busca) | Q(slug__icontains=busca) | Q(chamada__icontains=busca))
        jogos = list(jogos)
        site = endereco_do_site(request).rstrip("/")
        for jogo in jogos:
            jogo.url_publica = f"{site}/jogos/{jogo.slug}/"
            sistema = emu.SISTEMAS.get(jogo.sistema)
            jogo.como_roda = (
                "Endereço hospedado" if jogo.endereco
                else "Arquivo .html" if jogo.arquivo_html
                else ("HTML5 tirado do APK" if jogo.web_origem == "apk" else "Jogo web guardado pelo site") if jogo.web_versao
                else f"Emulador · {sistema.nome}" if sistema and emulador_pronto and jogo.emulador_pronto
                else "Emulador · faltam os arquivos" if jogo.sistema
                else "Só versão para computador" if jogo.so_versao_pc
                else "Sem onde jogar"
            )
            jogo.aguardando_arquivos = bool(jogo.sistema) and not (jogo.endereco or jogo.arquivo_html or jogo.web_versao) and not (emulador_pronto and jogo.emulador_pronto)
            jogo.motor_nome = MOTORES.get(jogo.motor, "") if jogo.motor else ""
            jogo.caminho_para_o_site = CAMINHO_PARA_O_SITE.get(jogo.motor or "desconhecido", "")
            jogo.versao_pc_url = self._url_do_arquivo(jogo.versao_pc)
            jogo.apk_motor_nome = jogos_apk.MOTORES.get(jogo.apk_motor, "") if jogo.apk_motor else ""
            jogo.apk_caminho = jogos_apk.caminho_para_o_site(jogo.apk_motor) if jogo.apk and jogo.apk_motor else ""
            # o card: o selo do estado, a sigla de como roda e o que dá para gerar
            # (desligado, o card mostra "Desligado": os dois selos vão no HTML e o interruptor escolhe)
            jogo.estado_ligado, jogo.estado_ligado_rotulo = _estado_quando_ligado(jogo)
            jogo.sigla = _sigla(jogo)
            jogo.gera_apk, jogo.gera_exe = _o_que_gera(jogo, emulador_pronto)
            jogo.aviso_licenca = _aviso_de_licenca(jogo) if (jogo.gera_apk or jogo.gera_exe) else ""

        todos = JogoCadastrado.objects.all()
        oficiais = self._oficiais(site, busca)
        return render(request, self.template_name, {
            "jogos": jogos,
            "jogos_dados": [self._serializar(jogo) for jogo in jogos],
            "oficiais": oficiais,
            "total_oficiais": len(arena.JOGOS),
            "busca": busca,
            "total": todos.count(),
            "total_ativos": todos.filter(ativo=True).count(),
            "total_com_apk": todos.exclude(apk="").count(),
            "total_so_pc": sum(1 for jogo in todos.only("endereco", "arquivo_html", "versao_pc", "versao_pc_link") if jogo.so_versao_pc),
            "total_apk_liberado": todos.exclude(apk="").filter(liberar_download=True).count(),
            "proporcoes": JogoCadastrado.PROPORCOES,
            "categorias": JogoCadastrado.CATEGORIAS,
            "site": site,
            "emulador": self._emulador_contexto(),
            "declaracao_de_direitos": DECLARACAO_DE_DIREITOS,
        })

    @staticmethod
    def _emulador_contexto():
        """O que a janela dos arquivos do emulador precisa saber: os sistemas e onde os arquivos vão."""
        return {**envio.contexto(), "limite_arquivo_mb": round(_limite_de_arquivo_grande() / MB)}

    @staticmethod
    def _oficiais(site, busca=""):
        """Os jogos que vêm com o site (core/arena.JOGOS), com o material deles.

        São motores feitos à mão, listados no código: não se editam por
        aqui e NÃO têm APK no site -- o jogo de verdade fica na máquina. A
        capa, o pôster e os textos são os mesmos do simulador.
        """
        texto = busca.lower()
        lista = []
        for jogo in arena.JOGOS:
            if texto and texto not in f"{jogo['titulo']} {jogo['slug']} {jogo['maquina']} {jogo['chamada']}".lower():
                continue
            lista.append({
                "slug": jogo["slug"],
                "titulo": jogo["titulo"],
                "maquina": jogo["maquina"],
                "chamada": jogo["chamada"],
                "descricao": jogo["descricao"],
                "comandos": jogo["comandos"],
                "cor": jogo["cor"],
                "capa": estatico(jogo["capa"]),
                "poster": estatico(jogo["poster"]) if jogo.get("poster") else "",
                "url_publica": f"{site}/jogos/{jogo['slug']}/",
            })
        return lista

    @staticmethod
    def _url_do_arquivo(campo):
        try:
            return campo.url if campo else ""
        except Exception:
            return ""

    @staticmethod
    def _nome_do_arquivo(campo):
        try:
            return campo.name.rsplit("/", 1)[-1] if campo else ""
        except Exception:
            return ""

    def _serializar(self, jogo):
        pode_apk, pode_exe = _o_que_gera(jogo, tabela_pronta(ArquivoEmulador))
        return {
            "id": jogo.pk,
            "nome": jogo.nome,
            "slug": jogo.slug,
            "chamada": jogo.chamada,
            "descricao": jogo.descricao,
            "comandos": jogo.comandos,
            "cor": jogo.cor,
            "ordem": jogo.ordem,
            "ativo": jogo.ativo,
            "endereco": jogo.endereco,
            "proporcao": jogo.proporcao,
            "liberar_download": jogo.liberar_download,
            "categoria": jogo.categoria,
            "feito_pela_lazer": jogo.feito_pela_lazer,
            "destaque": jogo.destaque,
            "particular": jogo.particular,
            "declaracao": (
                f"Declarado por {jogo.declaracao_direitos_por.get_username() if jogo.declaracao_direitos_por else 'alguém da equipe'}"
                f" em {jogo.declaracao_direitos_em:%d/%m/%Y %H:%M}" if jogo.declaracao_direitos_em else ""
            ),
            "acoes": jogo.acoes,
            "capa": jogo.capa_url,
            # a capa ENVIADA (vence) e a ilustrada da casa (seção 166), com a variação do "Gerar outra"
            "capa_enviada": jogo.capa_enviada_url,
            "capa_gerada": jogo.capa_gerada_url,
            "capa_semente": jogo.capa_semente,
            "poster": self._nome_do_arquivo(jogo.poster),
            "arquivo_html": self._nome_do_arquivo(jogo.arquivo_html),
            "apk": self._nome_do_arquivo(jogo.apk),
            # gerar o APK (Android) e o .exe (Windows) pelo painel: ver _o_que_gera
            "pode_gerar_apk": pode_apk,
            "gerar_apk": reverse("jogo_gerar_apk", args=[jogo.pk]) if jogo.pk else "",
            "pode_gerar_exe": pode_exe,
            "gerar_exe": reverse("jogo_gerar_exe", args=[jogo.pk]) if jogo.pk else "",
            "aviso_licenca": _aviso_de_licenca(jogo),
            "versao_pc": self._nome_do_arquivo(jogo.versao_pc),
            "versao_pc_link": jogo.versao_pc_link,
            "motor": jogo.motor,
            "apk_motor": jogo.apk_motor,
            "sistema": jogo.sistema,
            "emulador_resumo": jogo.emulador_resumo,
            "emulador_arquivos": self._arquivos_do_emulador(jogo),
        }

    @staticmethod
    def _arquivos_do_emulador(jogo):
        if not jogo.pk or not tabela_pronta(ArquivoEmulador):
            return []
        return [
            {"nome": a.nome, "papel": a.papel, "disco": a.disco, "tamanho": a.tamanho}
            for a in jogo.arquivos_emulador.all()
        ]

    # ------------------------------------------------------------ ações

    def _jogo_do_pedido(self, request):
        bruto = (request.POST.get("id") or "").strip()
        if not bruto.isdigit():
            return None
        return get_object_or_404(JogoCadastrado, pk=int(bruto))

    def acao_salvar(self, request):
        jogo = self._jogo_do_pedido(request)
        dados = request.POST
        if "particular" not in dados:
            # quem não escolheu a visibilidade fica no padrão: particular (seção 155)
            dados = dados.copy()
            dados["particular"] = "on" if jogo is None or jogo.particular else ""
        arquivos = request.FILES
        web = self._html5_do_apk(request, dados, jogo)
        if web is not None and not str(dados.get("liberar_download") or "").strip():
            # o APK virou o jogo do site; sem o download liberado, ele não precisa ficar guardado
            arquivos = arquivos.copy()
            arquivos.pop("apk", None)
        form = JogoForm(dados, arquivos, instance=jogo)
        if web is not None:
            form.instance._web_pendente = True
        if getattr(request, "_android_pacote", ""):
            form.instance.android_pacote = request._android_pacote  # o APK nativo já instalado no Android na nuvem
        if not form.is_valid():
            raise ErroDeFormulario(form.primeiro_erro())
        aviso_visibilidade = _visibilidade(form.instance, jogo, request)
        try:
            salvo = form.save()
            pacote = getattr(request, "_android_pacote", "")
            if pacote:
                salvo.android_pacote = pacote
                salvo.apk_motor = "android"
                salvo.save(update_fields=["android_pacote", "apk_motor"])
            if web is not None:
                from core import jogos_web

                jogos_web.publicar(salvo, web, "apk")
                salvo.apk_motor = "html5"
                salvo.save(update_fields=["apk_motor"])
        except Exception as erro:  # noqa: BLE001 -- o armazenamento recusou (tamanho, tipo, rede)
            if erro.__class__.__module__.split(".")[0] not in ("cloudinary", "urllib3", "requests", "botocore"):
                raise
            log.warning("armazenamento recusou um arquivo do jogo %s: %r", form.cleaned_data.get("slug"), erro)
            raise ErroDeFormulario(
                "O armazenamento de arquivos recusou o envio (o plano tem um limite por arquivo, ou a conexão "
                "caiu). Para a versão para computador, use o campo do link (Google Drive, Dropbox...)."
            ) from erro
        try:
            # a capa ilustrada já sai desenhada (nome, gênero, console ou "Gerar outra" mudaram)
            if getattr(settings, "CAPAS_ILUSTRADAS_AO_SALVAR", True):
                capas_geradas.garantir(salvo)
        except Exception:  # noqa: BLE001 -- sem ela agora, o cartão desenha na primeira visita
            log.warning("capa ilustrada do jogo %s não foi desenhada ao salvar", salvo.slug, exc_info=True)
        log.info(
            "jogo %s %s por %s (ativo=%s, endereco=%s, html=%s, apk=%s, pc=%s %s)",
            "editado" if jogo else "criado", salvo.slug, request.user.username,
            salvo.ativo, bool(salvo.endereco), bool(salvo.arquivo_html), bool(salvo.apk),
            bool(salvo.versao_pc or salvo.versao_pc_link), salvo.motor,
        )
        aguardando = salvo.roda_no_emulador and not (tabela_pronta(ArquivoEmulador) and salvo.emulador_pronto)
        if aguardando:
            situacao = "Agora envie os arquivos do jogo (o .cue e os .bin, a ROM...): a janela já abre."
        elif salvo.so_versao_pc:
            situacao = (
                "Ficou guardada a versão para computador: o jogo ainda não aparece no site, "
                "porque o navegador não roda .exe. Quando a versão para navegador ficar pronta, é só "
                "informar o endereço ou enviar o .html."
            )
        elif salvo.ativo:
            situacao = "Já está no ar em /jogos/%s/." % salvo.slug
        else:
            situacao = "Está desligado: ligue quando quiser publicar."
        if aviso_visibilidade:
            situacao = aviso_visibilidade + " " + situacao
        return self.sucesso(
            request,
            f"Jogo \"{salvo.nome}\" {'salvo' if jogo else 'cadastrado'}. " + situacao,
            jogo=self._serializar(salvo),
            abrir_emulador=aguardando,
        )

    def acao_capa_previa(self, request):
        """A prévia da capa ilustrada com o que está na janela (o jogo ainda não salvo): nada é guardado."""
        dados = request.POST
        jogo = self._jogo_do_pedido(request)
        categoria = (dados.get("categoria") or "").strip()
        sistema = (dados.get("sistema") or "").strip()
        try:
            semente = max(0, min(100000, int(dados.get("capa_semente") or 0)))
        except ValueError:
            semente = 0
        nome = (dados.get("nome") or "").strip()[:80] or "Nome do jogo"
        previa = {
            "nome": nome,
            "slug": ((dados.get("slug") or "").strip()[:80] or (jogo.slug if jogo else "")),
            "categoria": categoria if categoria in dict(JogoCadastrado.CATEGORIAS) else "",
            "sistema": sistema if sistema in emu.SISTEMAS else "",
            "cor": (dados.get("cor") or "").strip()[:9],
            "semente": semente,
            "licenca": (jogo.licenca or "").split(" ")[0] if jogo else "",
            "plataforma_nome": "",
        }
        return self.sucesso(request, "Prévia da capa pronta.", imagem=capas_geradas.data_url(previa))

    @staticmethod
    def _html5_do_apk(request, dados, jogo):
        """O APK enviado SEM outro jeito de jogar (endereço, .html, console): o jogo HTML5 de dentro.

        Devolve os arquivos do jogo (para publicar depois de salvar) ou None. APK nativo:
        a frase de app, e nada é guardado. Nada do APK roda no servidor (core/jogos_web.py).
        """
        from core import jogos_web

        apk = request.FILES.get("apk")
        if apk is None:
            return None
        outro_jeito = (
            str(dados.get("endereco") or "").strip() or request.FILES.get("arquivo_html")
            or str(dados.get("sistema") or "").strip()
            or (jogo is not None and (jogo.endereco or jogo.arquivo_html or jogo.sistema))
        )
        if outro_jeito:
            return None  # o APK é só o download do jogo, como antes
        if apk.size > _limite_de_arquivo_grande():
            raise ErroDeFormulario(f"O APK tem {_tamanho_legivel(apk.size)}; o limite é {_tamanho_legivel(_limite_de_arquivo_grande())}.",
                                   campo="apk", titulo="APK grande demais")
        try:
            _pasta, arquivos = jogos_web.html5_do_apk(apk)
        except jogos_web.ApkNativo as nativo:
            from core import android_nuvem

            if android_nuvem.ativo():
                # o Serviço Android ligado (seção 162): o APK nativo vai para o Android na nuvem
                apk.seek(0)
                try:
                    request._android_pacote = android_nuvem.cliente().instalar(apk.name, apk.read())
                except android_nuvem.ErroAndroid as erro:
                    raise ErroDeFormulario(erro.texto, campo="apk", titulo="Serviço Android") from erro
                apk.seek(0)
                log.info("APK nativo (%s) instalado no Android na nuvem por %s", nativo.motor, request.user.username)
                return None
            log.info("APK nativo recusado (%s) por %s", nativo.motor, request.user.username)
            raise ErroDeFormulario(str(nativo), campo="apk", titulo="APK nativo") from nativo
        except jogos_web.PacoteInvalido as erro:
            raise ErroDeFormulario(str(erro), campo="apk", titulo="APK recusado") from erro
        return arquivos

    def acao_alternar(self, request):
        jogo = self._jogo_do_pedido(request)
        if jogo is None:
            raise ErroDeFormulario("Jogo não encontrado.")
        # O interruptor do card manda o estado que a pessoa escolheu ("1" liga,
        # "0" desliga): dois toques seguidos, ou a tela velha aberta noutra aba,
        # não invertem a escolha dela. Sem o campo, alterna (como sempre foi).
        pedido = (request.POST.get("ativo") or "").strip()
        jogo.ativo = pedido == "1" if pedido in ("0", "1") else not jogo.ativo
        jogo.save(update_fields=["ativo", "atualizado"])
        log.info("jogo %s %s por %s", jogo.slug, "ligado" if jogo.ativo else "desligado", request.user.username)
        return self.sucesso(request, f"\"{jogo.nome}\" {'está no ar' if jogo.ativo else 'saiu do ar'}.", ativo=jogo.ativo)

    def acao_delete(self, request):
        # "delete" é a ação que a janela de confirmação compartilhada envia
        jogo = self._jogo_do_pedido(request)
        if jogo is None:
            raise ErroDeFormulario("Jogo não encontrado.")
        exigir_confirmacao_exclusao(request)
        nome, slug = jogo.nome, jogo.slug
        # a versão para computador também ocupa espaço: antes ela ficava órfã no armazenamento
        arquivos = [campo for campo in (jogo.capa, jogo.capa_gerada, jogo.poster, jogo.arquivo_html, jogo.apk, jogo.versao_pc) if campo]
        do_emulador = list(jogo.arquivos_emulador.all()) if tabela_pronta(ArquivoEmulador) else []
        jogo.delete()

        def apagar_depois():  # melhor esforço, e só depois de o registro sair de verdade
            for arquivo in arquivos:
                try:
                    arquivo.storage.delete(arquivo.name)
                except Exception as erro:  # noqa: BLE001
                    log.warning("arquivo do jogo %s não apagado: %r", slug, erro)
            envio.apagar_do_armazenamento(do_emulador, slug)

        transaction.on_commit(apagar_depois)
        log.warning("jogo %s EXCLUÍDO por %s", slug, request.user.username)
        return self.sucesso(request, f"\"{nome}\" foi excluído, com os arquivos.")

    # ------------------------------------------------- arquivos do emulador
    # O caminho inteiro (conferir, pedaços, confirmar) mora em
    # core/emulador_envio.py: o /system/ usa o mesmo. Aqui é só a casca.

    def _jogo_para_emulador(self, request):
        jogo = self._jogo_do_pedido(request)
        if jogo is None:
            raise ErroDeFormulario("Salve o jogo antes de enviar os arquivos.")
        if not tabela_pronta(ArquivoEmulador):
            raise ErroDeFormulario("O banco ainda não tem a tabela dos arquivos do emulador: rode a migração.")
        return jogo

    def acao_emulador_conferir(self, request):
        """Confere antes de enviar (sem `id`: só confere; com `id`: volta o plano de envio)."""
        jogo = self._jogo_do_pedido(request)
        if jogo is not None and not tabela_pronta(ArquivoEmulador):
            raise ErroDeFormulario("O banco ainda não tem a tabela dos arquivos do emulador: rode a migração.")
        analise, resposta = envio.conferir(jogo, request.POST, request.FILES, request.path)
        return self.sucesso(request, analise.resumo() if analise.ok else "Confira os arquivos.", **resposta)

    def acao_emulador_pedaco(self, request):
        """Um pedaço que veio para o próprio site (sem o Cloudinary: no computador, nos testes)."""
        return self.sucesso(request, "Pedaço guardado.", **envio.guardar_pedaco(request.POST, request.FILES))

    def acao_emulador_confirmar(self, request):
        jogo = self._jogo_para_emulador(request)
        analise, problemas = envio.confirmar(jogo, request.POST, request.FILES, endereco_do_site(request).rstrip("/"))
        log.info(
            "arquivos do emulador de %s guardados por %s: %s (%d arquivos)",
            jogo.slug, request.user.username, analise.resumo(), len(analise.pecas),
        )
        return self.sucesso(
            request, envio.mensagem_de_pronto(jogo, analise, problemas),
            analise=analise.para_json(), problemas_do_balde=list(problemas),
        )

    def acao_emulador_remover(self, request):
        jogo = self._jogo_para_emulador(request)
        envio.remover(jogo)
        log.info("arquivos do emulador de %s removidos por %s", jogo.slug, request.user.username)
        return self.sucesso(request, f"Os arquivos de \"{jogo.nome}\" saíram. O jogo sai do site até receber outros.")



#: A frase que quem publica um jogo no portal declara (seção 155).
DECLARACAO_DE_DIREITOS = (
    "Declaro que a Lazer & Sport tem o direito de distribuir este jogo ao público "
    "(é nosso, tem licença que permite, ou temos a autorização do dono)."
)


def _visibilidade(novo, antigo, request):
    """Particular é o padrão; publicar pede a declaração de direitos, gravada com quem e quando.

    Não bloqueia o envio: sem a declaração, um jogo que IA para o portal fica salvo como
    particular, com o recado. O jogo que já estava público antes desta regra continua
    público (o recado lembra que falta a declaração).
    """
    from django.utils import timezone

    if novo.particular:
        return ""
    declarou = str(request.POST.get("declaracao_direitos") or "").strip().lower() in ("on", "true", "1")
    if declarou:
        if not novo.declaracao_direitos_em or (antigo is not None and antigo.particular):
            novo.declaracao_direitos_em = timezone.now()
            novo.declaracao_direitos_por = request.user
        return ""
    if novo.declaracao_direitos_em:
        return ""
    ja_publico = antigo is not None and not antigo.particular
    if ja_publico:
        return "Continua no portal, mas falta a declaração de direitos: marque-a na próxima edição."
    novo.particular = True
    return ("Ficou PARTICULAR (só a equipe): para publicar no portal, marque a declaração de que a "
            "Lazer & Sport tem o direito de distribuir o jogo.")


def _aviso_de_licenca(jogo):
    from core.jogos_exe_gerar import aviso_de_licenca

    return aviso_de_licenca(jogo)


def _o_que_gera(jogo, tabela_do_emulador=True):
    """O que o painel consegue gerar deste jogo AGORA: (apk, exe).

    * jogo de console: precisa do sistema reconhecido e do arquivo do jogo já
      guardado -- sem ele, o gerador só devolveria "faltou o arquivo". O PSP e
      o DOS não vão para APK (o núcleo pede um isolamento que o app do Android
      não dá), mas vão para o .exe, que abre a página dele isolada;
    * jogo de um .html só: vai para os dois;
    * jogo só por endereço (ou só com a versão para computador): não tem o que
      empacotar, e os botões nem aparecem.
    """
    from core.jogos_apk_gerar import SEM_APK

    if jogo.sistema:
        if jogo.sistema not in emu.SISTEMAS or not jogo.pk or not tabela_do_emulador:
            return False, False
        tem_o_jogo = any(a.papel == ArquivoEmulador.JOGO for a in jogo.arquivos_emulador.all())
        return tem_o_jogo and jogo.sistema not in SEM_APK, tem_o_jogo
    tem_html = bool(jogo.arquivo_html)
    return tem_html, tem_html


def _estado_quando_ligado(jogo):
    """O selo do card com o jogo ligado: (chave, rótulo).

    Ligado nem sempre é "no ar": sem os arquivos do console, ou só com a
    versão para computador, o jogo ainda não aparece no site -- e o selo diz
    isso, em vez de um "No ar" que não é verdade. Desligado é sempre
    "Desligado" (o card cuida disso, para o interruptor trocar na hora).
    """
    if jogo.aguardando_arquivos:
        return "faltam", "Faltam arquivos"
    if jogo.so_versao_pc:
        return "so-pc", "Só para computador"
    if jogo.particular:
        return "particular", "Particular"
    if not (jogo.endereco or jogo.arquivo_html or jogo.sistema or jogo.web_versao):
        return "faltam", "Sem onde jogar"
    return "no-ar", "No ar"


def _sigla(jogo):
    """A etiqueta curta de como o jogo roda, no canto da arte: PS1, SNES, HTML5, LINK, PC."""
    from core.portal_jogos import SIGLAS

    if jogo.endereco:
        return "LINK"
    if jogo.arquivo_html or jogo.web_versao:
        return "HTML5"
    if jogo.sistema and jogo.sistema in emu.SISTEMAS:
        return SIGLAS.get(jogo.sistema, "CONSOLE")
    if jogo.sistema:
        return "CONSOLE"
    if jogo.so_versao_pc:
        return "PC"
    return ""


def _com_o_tamanho(resposta, arquivo):
    """O tamanho do arquivo num cabeçalho próprio, para a barra de progresso do painel.

    O GZipMiddleware comprime a resposta em fluxo e tira o Content-Length: sem
    ele, o navegador não sabe quanto falta. O X-Tamanho-Arquivo atravessa a
    compressão (e o painel conta os bytes já descomprimidos, que batem com ele).
    """
    posicao = arquivo.tell()
    arquivo.seek(0, 2)
    resposta["X-Tamanho-Arquivo"] = str(arquivo.tell() - posicao)
    arquivo.seek(posicao)
    return resposta


class JogoGerarApkView(SuperusuarioInternoRequiredMixin, View):
    """GERAR O APK (ANDROID) DE UM JOGO -- o .bat dos jogos, num clique (core/jogos_apk_gerar.py).

    GET  baixa o APK (para instalar no celular ou mandar para alguém).
    POST com publicar=1 gera e guarda no jogo como "Baixar o aplicativo" (o
         botão aparece na página do jogo quando o download está liberado).
    """

    def _gerar(self, request, pk):
        from core import jogos_apk_gerar

        jogo = get_object_or_404(JogoCadastrado.objects.prefetch_related("arquivos_emulador"), pk=pk)
        destino = tempfile.TemporaryFile()
        try:
            resumo = jogos_apk_gerar.gerar_apk(jogo, destino, request=request)
        except jogos_apk_gerar.ApkNaoDa as exc:
            destino.close()
            return jogo, None, str(exc)
        except Exception:  # noqa: BLE001 -- o painel mostra o motivo, o log guarda o resto
            destino.close()
            log.exception("gerar o APK de %s", jogo.slug)
            return jogo, None, "Não deu para gerar o APK agora (um arquivo do jogo não baixou?). Tente de novo."
        destino.seek(0)
        return jogo, (destino, resumo), ""

    def get(self, request, pk):
        jogo, pronto, erro = self._gerar(request, pk)
        if erro:
            return HttpResponse(erro, status=422, content_type="text/plain; charset=utf-8")
        destino, _resumo = pronto
        resposta = FileResponse(destino, as_attachment=True, filename=f"{jogo.slug}.apk",
                                content_type="application/vnd.android.package-archive")
        resposta["Cache-Control"] = "no-store"
        return _com_o_tamanho(resposta, destino)

    def post(self, request, pk):
        jogo, pronto, erro = self._gerar(request, pk)
        if erro:
            return JsonResponse({"ok": False, "erro": erro}, status=422)
        destino, resumo = pronto
        destino.seek(0, 2)
        tamanho = destino.tell()
        limite = _limite_de_arquivo_grande()
        if tamanho > limite:
            destino.close()
            return JsonResponse({"ok": False, "erro": f"O APK ficou com {_tamanho_legivel(tamanho)}: o site guarda até "
                                 f"{_tamanho_legivel(limite)}. Baixe e mande o arquivo direto."}, status=422)
        destino.seek(0)
        jogo.apk.save(f"{jogo.slug}.apk", File(destino), save=False)
        jogo.apk_motor = "html5"
        jogo.liberar_download = True
        jogo.save(update_fields=["apk", "apk_motor", "liberar_download"])
        destino.close()
        return JsonResponse({"ok": True, "tamanho": _tamanho_legivel(tamanho), "versao": resumo["versao"],
                             "mensagem": f"APK publicado ({_tamanho_legivel(tamanho)}): o botão “Baixar o aplicativo” "
                                         "já aparece na página do jogo."})


class JogoGerarExeView(SuperusuarioInternoRequiredMixin, View):
    """GERAR O PROGRAMA DE WINDOWS (.exe) DE UM JOGO (core/jogos_exe_gerar.py).

    GET  baixa o .exe (dois cliques e o jogo abre, sem internet).
    POST guarda o .exe no jogo, como a "versão para computador".
    """

    def _gerar(self, request, pk):
        from core import jogos_exe_gerar
        from core.jogos_apk_gerar import ApkNaoDa

        jogo = get_object_or_404(JogoCadastrado.objects.prefetch_related("arquivos_emulador"), pk=pk)
        destino = tempfile.TemporaryFile()
        try:
            resumo = jogos_exe_gerar.gerar_exe(jogo, destino, request=request)
        except ApkNaoDa as exc:
            destino.close()
            return jogo, None, str(exc)
        except Exception:  # noqa: BLE001 -- o painel mostra o motivo, o log guarda o resto
            destino.close()
            log.exception("gerar o .exe de %s", jogo.slug)
            return jogo, None, "Não deu para gerar o .exe agora (um arquivo do jogo não baixou?). Tente de novo."
        destino.seek(0)
        return jogo, (destino, resumo), ""

    def get(self, request, pk):
        jogo, pronto, erro = self._gerar(request, pk)
        if erro:
            return HttpResponse(erro, status=422, content_type="text/plain; charset=utf-8")
        destino, _resumo = pronto
        resposta = FileResponse(destino, as_attachment=True, filename=f"{jogo.slug}.exe",
                                content_type="application/vnd.microsoft.portable-executable")
        resposta["Cache-Control"] = "no-store"
        return _com_o_tamanho(resposta, destino)

    def post(self, request, pk):
        jogo, pronto, erro = self._gerar(request, pk)
        if erro:
            return JsonResponse({"ok": False, "erro": erro}, status=422)
        destino, resumo = pronto
        destino.seek(0, 2)
        tamanho = destino.tell()
        limite = _limite_de_arquivo_grande()
        if tamanho > limite:
            destino.close()
            return JsonResponse({"ok": False, "erro": f"O .exe ficou com {_tamanho_legivel(tamanho)}: o site guarda até "
                                 f"{_tamanho_legivel(limite)}. Baixe e mande o arquivo direto."}, status=422)
        destino.seek(0)
        jogo.versao_pc.save(f"{jogo.slug}.exe", File(destino), save=False)
        jogo.save(update_fields=["versao_pc"])
        destino.close()
        return JsonResponse({"ok": True, "tamanho": _tamanho_legivel(tamanho), "versao": resumo["versao"],
                             "mensagem": f".exe guardado como a versão para computador ({_tamanho_legivel(tamanho)})."})
