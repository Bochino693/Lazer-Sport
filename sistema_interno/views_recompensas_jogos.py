"""ANÚNCIOS E PRESENTES DOS JOGOS (/site/recompensas-jogos/; LEIA-ME-V10, seção 153).

A tela da Gestão (e do dono) para o que dá pontos na área de jogos:

* os PRESENTES PELO TEMPO DE JOGO: liga/desliga, os marcos (minutos de jogo no
  dia) e os pontos de cada presente, o limite por dia e, se quiser, um cupom da
  loja de pontos no lugar dos pontos em um dos presentes;
* os ANÚNCIOS COM RECOMPENSA (seção 153.2): liga/desliga, pontos por anúncio
  visto até o fim, limite por dia e intervalo; os VÍDEOS DOS PARCEIROS
  (arquivo ou link, tempo mínimo para contar, período, para onde o clique
  leva);
* os NÚMEROS: presentes abertos e pontos dados; exibições, vistas até o fim,
  cliques e pontos dos anúncios -- por dia e por anúncio (o que se mostra a
  quem anuncia).

As regras moram em core/recompensas_jogos.py; aqui só se lê, confere e grava
a configuração. Sem select: as escolhas são chips.
"""

from __future__ import annotations

from django.shortcuts import render
from django.views.generic import View

from django.shortcuts import get_object_or_404
from django.utils import timezone

from core import anuncios_jogos
from core import recompensas_jogos as regras
from core.models import ConfigRecompensasJogos, RecompensaCupom, VideoAnuncioJogos

from .permissoes import GESTAO
from .utils import ErroDeFormulario, data, texto
from .views import InternoRequiredMixin, RespostaJSONMixin

#: Quantas linhas de marco a tela mostra (as vazias não contam).
LINHAS_DE_MARCO = regras.MARCOS_MAXIMO
#: Quantos dias de números a tela mostra.
DIAS_DE_NUMEROS = 14
#: O vídeo enviado: até 15 MB (ele mora no banco do site; vídeo maior, por link).
VIDEO_MAXIMO = 15 * 1024 * 1024
VIDEO_TIPOS = {".mp4": "video/mp4", ".webm": "video/webm"}


def _inteiro(request, campo, rotulo, minimo, maximo, padrao=None):
    bruto = (request.POST.get(campo) or "").strip()
    if not bruto:
        if padrao is not None:
            return padrao
        raise ErroDeFormulario(f"Informe {rotulo}.", campo=campo, titulo="Confira o campo")
    if not bruto.isdigit() or not (minimo <= int(bruto) <= maximo):
        raise ErroDeFormulario(
            f"{rotulo[0].upper() + rotulo[1:]}: use um número inteiro de {minimo} a {maximo}.",
            campo=campo, titulo="Confira o campo",
        )
    return int(bruto)


#: Onde o script do Google pode entrar (a área de jogos) e onde nunca entra.
PAGINAS_COM_GOOGLE = "/jogos/ e as páginas de cada jogo"
PAGINAS_SEM_GOOGLE = "loja, carrinho, finalização da compra, Meus pedidos, assinatura de contrato e o painel"


def situacao_adsense(cfg) -> list[dict]:
    """As conferências que o próprio servidor faz, sem chamar ninguém de fora (seção 154).

    Cada item: {"nivel": "ok" | "aviso" | "erro", "titulo", "detalhe"}.
    """
    from django.template.loader import get_template

    itens = []

    def item(nivel, titulo, detalhe):
        itens.append({"nivel": nivel, "titulo": titulo, "detalhe": detalhe})

    cliente = cfg.google_cliente or ""
    if regras.FORMATO_CLIENTE.match(cliente):
        item("ok", "Código de editor válido", cliente)
    elif cliente:
        item("erro", "Código de editor fora do formato", "É “ca-pub-” e 16 números.")
    else:
        item("erro", "Sem código de editor", "Cole o código do AdSense (Conta › Informações da conta).")

    item("ok" if cfg.google_ligado else "erro", "Google ligado" if cfg.google_ligado else "Google desligado",
         "Os anúncios do Google aparecem na área de jogos." if cfg.google_ligado
         else "Nenhum anúncio do Google aparece até ligar.")

    if cfg.google_teste:
        item("erro", "Modo de teste LIGADO",
             "Os anúncios premiados do Google saem simulados e não rendem. Desligue para começar a ganhar.")
    else:
        item("ok", "Modo de teste desligado", "Os anúncios são de verdade (depois da aprovação do AdSense).")

    linha = regras.linha_ads_txt(cfg).strip()
    if linha:
        item("ok", "/ads.txt com a linha certa", linha)
    else:
        item("erro", "/ads.txt sem a linha do Google", "Ele sai sozinho quando o código de editor estiver salvo.")

    if regras.google_na_pagina(cfg):
        item("ok", "Script do Google só na área de jogos",
             f"Carrega em {PAGINAS_COM_GOOGLE}, depois de a página abrir. Nunca na {PAGINAS_SEM_GOOGLE}.")
    else:
        item("aviso", "Script do Google não carrega", "Ligue o Google (e os anúncios automáticos ou os premiados).")

    if regras.google_ativo(cfg) and cfg.google_automaticos:
        item("aviso", "Anúncios automáticos: ligados aqui",
             "Confira que estão ligados também no AdSense (Anúncios › Por site › lazersport.com.br › Anúncios automáticos).")
    elif not cfg.google_automaticos:
        item("aviso", "Anúncios automáticos: desligados aqui",
             "Só os anúncios premiados. Se o AdSense estiver com Anúncios automáticos ligado, exclua /jogos/ lá.")

    item("ok" if cfg.google_infantil else "aviso",
         "Público infantil marcado" if cfg.google_infantil else "Público infantil DESMARCADO",
         "Os pedidos saem com o sinal de criança (TFAT e TFCD)." if cfg.google_infantil
         else "O portal tem jogos Kids: recomendamos marcar.")

    try:
        politica = get_template("privacidade.html").template.source
    except Exception:  # noqa: BLE001
        politica = ""
    if "adssettings.google.com" in politica and "usam cookies" in politica:
        item("ok", "Política de privacidade com os anúncios", "Cookies do Google, como desativar e o público infantil (/privacidade/).")
    else:
        item("erro", "Política de privacidade sem os anúncios", "O AdSense exige o aviso de cookies de publicidade.")
    return itens


class RecompensasJogosView(RespostaJSONMixin, InternoRequiredMixin, View):
    template_name = "recompensas_jogos_inner.html"
    rota_padrao = "recompensas_jogos"
    #: Cobrado no dispatch (o superusuário passa): vale para o GET e o POST.
    funcoes_necessarias = (GESTAO,)

    def get(self, request):
        cfg = regras.config()
        hoje = timezone.localdate()
        presentes = regras.numeros_dos_presentes(DIAS_DE_NUMEROS, hoje)
        anuncios = anuncios_jogos.numeros(DIAS_DE_NUMEROS, hoje)
        videos = [self._cartao(v, hoje) for v in VideoAnuncioJogos.objects.order_by("-ativo", "ordem", "-id")]
        minutos = regras.ler_numeros(cfg.presentes_marcos)
        pontos = regras.ler_numeros(cfg.presentes_pontos)
        linhas = []
        for i in range(LINHAS_DE_MARCO):
            linhas.append({
                "numero": i + 1,
                "minutos": minutos[i] if i < len(minutos) else "",
                "pontos": pontos[i] if i < len(pontos) else "",
            })
        return render(request, self.template_name, {
            "cfg": cfg,
            "linhas_marco": linhas,
            "recompensas": list(RecompensaCupom.objects.filter(ativo=True).order_by("ordem", "custo_pontos")),
            "presentes": presentes,
            "anuncios": anuncios,
            "dias": [
                {"dia": p["dia"], "abertos": p["abertos"], "pontos_presentes": p["pontos"], "exibicoes": a["exibicoes"],
                 "vistas": a["vistas"], "cliques": a["cliques"], "pontos_anuncios": a["pontos"]}
                for p, a in zip(presentes["dias"], anuncios["dias"])
            ],
            "dias_de_numeros": DIAS_DE_NUMEROS,
            "videos": videos,
            "videos_dados": {str(c["dados"]["id"]): c["dados"] for c in videos},
            "video_maximo_mb": VIDEO_MAXIMO // (1024 * 1024),
            "google_ativo": regras.google_ativo(cfg),
            "situacao_adsense": situacao_adsense(cfg),
            "fichas_jogos": self._fichas(),
            "android": self._android(),
        })

    @staticmethod
    def _android():
        """O Serviço Android na nuvem (seção 162): a configuração, o token (só se existe) e as sessões agora."""
        from django.db.models import Count

        from core import android_nuvem
        from core.models import SessaoAndroid

        cfg = android_nuvem.config()
        agora = {l["estado"]: l["n"] for l in SessaoAndroid.objects.filter(estado__in=["fila", "ativa"]).values("estado").annotate(n=Count("id"))}
        return {"cfg": cfg, "tem_token": bool(android_nuvem.token_da_api()), "ativo": android_nuvem.ativo(cfg),
                "ativas": agora.get("ativa", 0), "fila": agora.get("fila", 0)}

    @staticmethod
    def _fichas():
        """Os jogos do portal com o preço da ficha e os números (seção 161)."""
        from core import fichas
        from core.models import FichaJogo

        precos = {f.slug: f for f in FichaJogo.objects.all()}
        numeros = fichas.numeros(DIAS_DE_NUMEROS)
        lista = []
        for jogo in fichas.todos_os_jogos():
            preco = precos.get(jogo["slug"])
            lista.append({**jogo, "custo": preco.custo if preco else 0, "minutos": preco.minutos if preco else fichas.MINUTOS_PADRAO,
                          "numeros": numeros.get(jogo["slug"])})
        return lista

    @staticmethod
    def _cartao(video, hoje):
        if not video.ativo:
            situacao, classe = "Desativado", "off"
        elif not video.endereco:
            situacao, classe = "Sem vídeo", "off"
        elif video.inicio and video.inicio > hoje:
            situacao, classe = f"Começa em {video.inicio:%d/%m}", "agendado"
        elif video.fim and video.fim < hoje:
            situacao, classe = f"Terminou em {video.fim:%d/%m}", "off"
        else:
            situacao, classe = "No ar", "no-ar"
        return {
            "obj": video, "situacao": situacao, "classe": classe,
            "dados": {
                "id": video.pk, "titulo": video.titulo, "parceiro": video.parceiro, "video_link": video.video_link,
                "tem_arquivo": bool(video.video), "duracao_minima": video.duracao_minima, "link": video.link,
                "botao": video.botao, "inicio": video.inicio.isoformat() if video.inicio else "",
                "fim": video.fim.isoformat() if video.fim else "", "ordem": video.ordem, "ativo": video.ativo,
            },
        }

    # ------------------------------------------------------------ os presentes
    def acao_salvar_presentes(self, request):
        cfg = ConfigRecompensasJogos.objects.select_for_update().filter(pk=1).first() or ConfigRecompensasJogos(pk=1)
        cfg.presentes_ligados = request.POST.get("presentes_ligados") in ("1", "on", "true")

        minutos, pontos = [], []
        for i in range(1, LINHAS_DE_MARCO + 1):
            m = (request.POST.get(f"marco_{i}") or "").strip()
            p = (request.POST.get(f"pontos_{i}") or "").strip()
            if not m and not p:
                continue
            m = _inteiro(request, f"marco_{i}", f"os minutos do {i}º presente", 1, 24 * 60)
            p = _inteiro(request, f"pontos_{i}", f"os pontos do {i}º presente", 0, 5000)
            if minutos and m <= minutos[-1]:
                raise ErroDeFormulario(
                    f"O {i}º presente precisa vir depois do anterior ({minutos[-1]} min): "
                    "os marcos vão crescendo (ex.: 30, 120, 240).",
                    campo=f"marco_{i}", titulo="Confira os marcos",
                )
            minutos.append(m)
            pontos.append(p)
        if cfg.presentes_ligados and not minutos:
            raise ErroDeFormulario("Informe pelo menos um marco (minutos e pontos) ou desligue os presentes.",
                                   campo="marco_1", titulo="Confira os marcos")
        cfg.presentes_marcos = ",".join(map(str, minutos))
        cfg.presentes_pontos = ",".join(map(str, pontos))
        cfg.presentes_por_dia = _inteiro(request, "presentes_por_dia", "o limite de presentes por dia", 0, LINHAS_DE_MARCO)

        numero = _inteiro(request, "presente_cupom_numero", "o presente que dá cupom", 0, LINHAS_DE_MARCO, padrao=0)
        recompensa = None
        if numero:
            ident = (request.POST.get("presente_recompensa") or "").strip()
            recompensa = RecompensaCupom.objects.filter(pk=ident, ativo=True).first() if ident.isdigit() else None
            if recompensa is None:
                raise ErroDeFormulario("Escolha qual cupom da loja de pontos vai no presente (ou “Nenhum”).",
                                       campo="presente_recompensa", titulo="Falta o cupom")
            if numero > len(minutos):
                raise ErroDeFormulario(f"Não há o {numero}º presente: cadastre o marco dele ou escolha outro.",
                                       campo="presente_cupom_numero", titulo="Confira o cupom")
        cfg.presente_cupom_numero = numero
        cfg.presente_recompensa = recompensa
        cfg.atualizado_por = request.user
        cfg.save()
        return self.sucesso(request, "Presentes salvos. Valem a partir do próximo pulso de quem está jogando.")

    # ------------------------------------------------------------ as fichas dos jogos (seção 161)
    def acao_salvar_fichas(self, request):
        from core import fichas
        from core.models import FichaJogo

        validos = {j["slug"]: j["nome"] for j in fichas.todos_os_jogos()}
        mudou = 0
        for slug in request.POST.getlist("ficha_slug"):
            if slug not in validos:
                continue
            custo = _inteiro(request, f"custo_{slug}", f"o custo de {validos[slug]}", 0, 100000, padrao=0)
            minutos = _inteiro(request, f"minutos_{slug}", f"os minutos por ficha de {validos[slug]}", 1, 600,
                               padrao=fichas.MINUTOS_PADRAO)
            linha = FichaJogo.objects.filter(slug=slug).first()
            if linha is None and not custo and minutos == fichas.MINUTOS_PADRAO:
                continue
            if linha is None:
                linha = FichaJogo(slug=slug)
            if (linha.custo, linha.minutos) != (custo, minutos) or linha.pk is None:
                linha.custo, linha.minutos = custo, minutos
                linha.save()
                mudou += 1
        fichas.limpar_config()
        return self.sucesso(request, f"Fichas salvas ({mudou} jogo{'s' if mudou != 1 else ''} mudado{'s' if mudou != 1 else ''}). "
                                     "Custo 0 é grátis.")

    # ------------------------------------------------------------ o Serviço Android (seção 162)
    def acao_salvar_android(self, request):
        from core import android_nuvem
        from core.models import ConfigAndroidNuvem

        cfg = ConfigAndroidNuvem.objects.select_for_update().filter(pk=1).first() or ConfigAndroidNuvem(pk=1)
        cfg.ligado = request.POST.get("android_ligado") in ("1", "on", "true")
        endereco = (request.POST.get("android_endereco") or "").strip().rstrip("/")
        if endereco and not endereco.startswith("https://"):
            raise ErroDeFormulario("O endereço da API precisa começar com https:// (a conversa com o serviço vai cifrada).",
                                   campo="android_endereco", titulo="Confira o endereço")
        if cfg.ligado and not endereco:
            raise ErroDeFormulario("Informe o endereço da API do serviço ou desligue.", campo="android_endereco", titulo="Falta o endereço")
        if cfg.ligado and not android_nuvem.token_da_api():
            raise ErroDeFormulario("Falta o token: crie a variável de ambiente ANDROID_NUVEM_TOKEN no Render (o mesmo do serviço) "
                                   "e reinicie. O token não é guardado no painel.", campo="android_ligado", titulo="Falta o token")
        cfg.endereco = endereco
        cfg.sessoes_max = _inteiro(request, "android_sessoes", "as sessões ao mesmo tempo", 0, 200)
        cfg.minutos_max = _inteiro(request, "android_minutos", "os minutos por sessão", 5, 240)
        cfg.save()
        android_nuvem.limpar_config()
        return self.sucesso(request, "Serviço Android salvo.")

    def acao_testar_android(self, request):
        from core import android_nuvem

        android_nuvem.limpar_config()
        try:
            saude = android_nuvem.cliente().saude()
        except android_nuvem.ErroAndroid as erro:
            raise ErroDeFormulario(erro.texto, campo="android_endereco", titulo="O serviço não respondeu") from erro
        return self.sucesso(request, f"Serviço Android respondeu: {saude.get('android', 'ok')} · "
                                     f"{saude.get('livres', '?')} Android livre(s) de {saude.get('total', '?')}.")

    # ------------------------------------------------------------ os anúncios
    def acao_salvar_anuncios(self, request):
        cfg = ConfigRecompensasJogos.objects.select_for_update().filter(pk=1).first() or ConfigRecompensasJogos(pk=1)
        cfg.anuncios_ligados = request.POST.get("anuncios_ligados") in ("1", "on", "true")
        cfg.pontos_por_anuncio = _inteiro(request, "pontos_por_anuncio", "os pontos por anúncio", 0, 1000)
        cfg.anuncios_por_dia = _inteiro(request, "anuncios_por_dia", "o limite de anúncios por dia", 0, 100)
        cfg.intervalo_anuncios = _inteiro(request, "intervalo_anuncios", "o intervalo entre anúncios", 0, 24 * 60)
        cfg.atualizado_por = request.user
        cfg.save()
        return self.sucesso(request, "Anúncios salvos.")

    def acao_salvar_video(self, request):
        ident = (request.POST.get("id") or "").strip()
        video = get_object_or_404(VideoAnuncioJogos, pk=ident) if ident.isdigit() else VideoAnuncioJogos()
        video.titulo = texto(request, "titulo", obrigatorio=True, rotulo="o título", limite=80)
        video.parceiro = texto(request, "parceiro", rotulo="Parceiro", limite=80)
        video.video_link = texto(request, "video_link", rotulo="Link do vídeo", limite=500)
        if video.video_link and not video.video_link.startswith("https://"):
            raise ErroDeFormulario("O link do vídeo precisa começar com https:// (um arquivo MP4 ou WebM).",
                                   campo="video_link", titulo="Confira o link")
        arquivo = request.FILES.get("video")
        if arquivo is not None:
            import os

            extensao = os.path.splitext(arquivo.name or "")[1].lower()
            if extensao not in VIDEO_TIPOS:
                raise ErroDeFormulario("Envie o vídeo em MP4 ou WebM.", campo="video", titulo="Confira o vídeo")
            if arquivo.size > VIDEO_MAXIMO:
                raise ErroDeFormulario(
                    f"O vídeo passa de {VIDEO_MAXIMO // (1024 * 1024)} MB. Reduza o arquivo ou use o link de um vídeo hospedado fora.",
                    campo="video", titulo="Vídeo grande demais")
            inicio = arquivo.read(64)
            arquivo.seek(0)
            # o começo do arquivo diz o que ele é (MP4: "ftyp" no byte 4; WebM: a assinatura EBML)
            if not (inicio[4:8] == b"ftyp" or inicio[:4] == b"\x1a\x45\xdf\xa3"):
                raise ErroDeFormulario("Este arquivo não é um vídeo MP4 ou WebM.", campo="video", titulo="Confira o vídeo")
            arquivo.name = f"anuncio{extensao}"
            video.video = arquivo
        elif request.POST.get("remover_arquivo") == "1":
            video.video = None
        if not video.video and not video.video_link:
            raise ErroDeFormulario("Envie o arquivo do vídeo ou informe o link dele.", campo="video", titulo="Falta o vídeo")
        video.duracao_minima = _inteiro(request, "duracao_minima", "os segundos para contar como visto", 3, 180)
        video.link = texto(request, "link", rotulo="Para onde o clique leva", limite=500)
        if video.link and not video.link.startswith(("https://", "http://")):
            raise ErroDeFormulario("O link do parceiro precisa começar com https://.", campo="link", titulo="Confira o link")
        video.botao = texto(request, "botao", rotulo="Texto do botão", limite=30) or "Conhecer"
        video.inicio = data(request.POST.get("inicio"), "Começa em")
        video.fim = data(request.POST.get("fim"), "Termina em")
        if video.inicio and video.fim and video.fim < video.inicio:
            raise ErroDeFormulario("O fim vem antes do começo.", campo="fim", titulo="Confira o período")
        video.ordem = _inteiro(request, "ordem", "a ordem", 0, 999, padrao=100)
        video.ativo = request.POST.get("ativo") in ("1", "on", "true")
        video.save()
        return self.sucesso(request, f"Vídeo “{video.titulo}” salvo.")

    def acao_alternar_video(self, request):
        ident = (request.POST.get("id") or "").strip()
        video = get_object_or_404(VideoAnuncioJogos, pk=ident) if ident.isdigit() else None
        if video is None:
            raise ErroDeFormulario("Vídeo não encontrado.")
        video.ativo = not video.ativo
        video.save(update_fields=["ativo", "atualizado"])
        return self.sucesso(request, f"Vídeo “{video.titulo}” {'ativado' if video.ativo else 'desativado'}.")

    # ------------------------------------------------------------ o Google (seção 153.3)
    def acao_salvar_google(self, request):
        cfg = ConfigRecompensasJogos.objects.select_for_update().filter(pk=1).first() or ConfigRecompensasJogos(pk=1)
        cliente = "".join((request.POST.get("google_cliente") or "").split()).lower()
        if cliente.startswith("pub-"):
            cliente = "ca-" + cliente
        if cliente and not regras.FORMATO_CLIENTE.match(cliente):
            raise ErroDeFormulario(
                "O código de editor é “ca-pub-” e 16 números, como aparece no AdSense (Conta > Informações da conta).",
                campo="google_cliente", titulo="Confira o código")
        ligado = request.POST.get("google_ligado") in ("1", "on", "true")
        if ligado and not cliente:
            raise ErroDeFormulario("Para ligar, informe o código de editor do AdSense (ca-pub-…).",
                                   campo="google_cliente", titulo="Falta o código")
        cfg.google_cliente = cliente
        cfg.google_ligado = ligado
        cfg.google_infantil = request.POST.get("google_infantil") in ("1", "on", "true")
        cfg.google_teste = request.POST.get("google_teste") in ("1", "on", "true")
        cfg.google_automaticos = request.POST.get("google_automaticos") in ("1", "on", "true")
        cfg.atualizado_por = request.user
        cfg.save()
        if not ligado:
            return self.sucesso(request, "Google salvo (desligado). Os anúncios seguem com os vídeos dos parceiros.")
        return self.sucesso(request, "Google ligado" + (" em modo de teste" if cfg.google_teste else "")
                            + ". Sem anúncio do Google na hora, entra o vídeo do parceiro.")
