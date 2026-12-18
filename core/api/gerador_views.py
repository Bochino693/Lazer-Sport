# core/api/gerador_views.py
#
# A API do GERADOR DE APK (o programa de Windows da pasta gerador_apk/).
#
# O Gerador entra com o mesmo login do site (POST /api/v1/auth/login/, que
# já tem o freio de senha errada) e recebe o token. Daí para frente, tudo
# aqui exige esse token E ser SUPERADMINISTRADOR (por enquanto só o dono do
# site usa o Gerador; a permissão "Pode usar o Gerador de APK" fica pronta
# para liberar outros depois).
#
#   GET  /api/v1/gerador/eu/               quem sou e o que o site já tem configurado
#   GET  /api/v1/gerador/jogos/            os jogos e as variantes de montagem (jogo novo do GitHub entra sozinho)
#   GET  /api/v1/gerador/app/              a versão publicada do próprio Gerador e o link para se atualizar
#   GET  /api/v1/gerador/motor/            link temporário de um motor pronto do Godot (o Gerador não compila no PC)
#   POST /api/v1/gerador/licencas/         gera o serial de UMA máquina nova
#   GET  /api/v1/gerador/licencas/buscar/  acha uma máquina pelo serial ou pelo Nº
#   POST /api/v1/gerador/fonte/            link temporário do zip do código (GitHub)
#   GET  /api/v1/gerador/commits/          o commit atual de todas as versões (conferência)
#   GET  /api/v1/gerador/chave/            a chave da criptografia (nunca fica em disco no site)
#   POST /api/v1/gerador/apks/             registra o APK montado (histórico)

from django.conf import settings
from django.urls import reverse
from rest_framework import status
from rest_framework.authentication import TokenAuthentication
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from core import gerador_apk, gerador_descoberta
from core.models import ApkGerado, Estabelecimentos, LicencaMaquina
from core.views_redirects import _origem_interna

#: A versão mais velha do Gerador que ainda conversa com esta API. Quando
#: a API mudar de um jeito incompatível, sobe aqui e o Gerador avisa para
#: baixar a versão nova.
#:
#: 2.1.0 é a primeira que monta jogo que chega sem preset e sem trava (os
#: que entram sozinhos pelo GitHub) e que se atualiza sozinha (gerador/app/).
#: 2.1.1 é a primeira que monta o jogo com o motor BLINDADO: nas anteriores,
#: um arquivo "override.cfg" ao lado do jogo tirava a trava de licença
#: (LEIA-ME 178). Por isso a 2.1.0 deixa de ser aceita: ela se troca
#: sozinha pela 2.1.1 e nenhum arquivo novo sai com o motor antigo.
VERSAO_MINIMA_APP = "2.1.1"


class PodeGerarAPK(BasePermission):
    # Por enquanto SÓ o superadministrador entra no Gerador. (A permissão
    # "Pode usar o Gerador de APK" fica pronta para liberar outros depois,
    # mas hoje não basta: exigimos is_superuser.)
    message = (
        "Por enquanto só o superadministrador pode usar o Gerador. "
        "Entre com a conta de dono do site."
    )

    def has_permission(self, request, view):
        user = request.user
        if user is None or not user.is_authenticated or not user.is_active:
            return False
        return bool(user.is_superuser)


class _GeradorAPI(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [PodeGerarAPK]


def _link_do_app(request) -> str:
    """Onde o Gerador manda buscar a versão nova: o download PROTEGIDO do painel.

    É o endereço do painel interno (pede o login de superadministrador e
    entrega o arquivo -- sistema_interno/views_licencas.GeradorBaixarInnerView),
    não um link público. GERADOR_APP_URL preenchida é a saída de emergência.
    """
    fixo = (getattr(settings, "GERADOR_APP_URL", "") or "").strip()
    if fixo:
        return fixo
    return _origem_interna(request) + reverse("gerador_baixar_inner", urlconf="sistema_interno.urls")


def _normalizar_serial(texto: str) -> str:
    """Mesmo jeito do jogo: sem espaço nem traço, maiúsculo."""
    return (texto or "").strip().upper().replace("-", "").replace(" ", "")


def _serial_formatado(texto: str) -> str:
    norm = _normalizar_serial(texto)
    if len(norm) != 16:
        return ""
    return "-".join(norm[i:i + 4] for i in range(0, 16, 4))


def _licenca_json(lic: LicencaMaquina) -> dict:
    return {
        "id": lic.pk,
        "serial": lic.serial,
        "numero_maquina": lic.numero_maquina,
        "jogo": lic.slug_do_jogo,
        "jogo_titulo": lic.jogo_titulo,
        "estabelecimento": lic.estabelecimento.nome_estabelecimento if lic.estabelecimento_id else "",
        "apelido": lic.apelido or "",
        "ativo": lic.ativo,
        "criado": lic.criacao.isoformat() if lic.criacao else None,
    }


class GeradorEuAPI(_GeradorAPI):
    """Confere o login e diz o que o site já tem pronto.

    `?atualizar=1` é o botão "Conferir agora" do Gerador: a versão publicada
    não sai da memória do site, é perguntada de novo ao GitHub (no máximo
    uma vez a cada 30 s). Sem isso, vale a versão lembrada por dois minutos.
    """

    def get(self, request):
        user = request.user
        chave = gerador_apk.chave_cripto()
        na_hora = request.query_params.get("atualizar") == "1"
        return Response({
            "usuario": user.get_username(),
            "nome": user.get_full_name() or user.get_username(),
            "superusuario": user.is_superuser,
            "chave_configurada": bool(chave),
            "digital_chave": gerador_apk.digital_da_chave(chave),
            "github_configurado": gerador_apk.github_configurado(),
            "versao_minima_app": VERSAO_MINIMA_APP,
            # a versão publicada agora ("" se o GitHub não respondeu): o
            # Gerador compara com a dele e se atualiza por gerador/app/
            "versao_app": gerador_apk.versao_publicada_do_app(na_hora=na_hora),
            "link_app": _link_do_app(request),
            "motores": list(gerador_apk.MOTORES),
        })


class GeradorJogosAPI(_GeradorAPI):
    """Os jogos e as versões de montagem -- os fixos e os que entraram sozinhos.

    É aqui que o site procura jogo novo no GitHub: se a última procura foi
    há mais de dez minutos, procura antes de responder; `?atualizar=1`
    procura na hora (no máximo uma vez a cada 30 s). Se o GitHub falhar, a
    resposta é a lista que o site já conhece.
    """

    def get(self, request):
        gerador_descoberta.procurar_se_preciso(forcar=request.query_params.get("atualizar") == "1")
        return Response({"jogos": gerador_apk.jogos_do_gerador()})


class GeradorAppAPI(_GeradorAPI):
    """A versão publicada do PRÓPRIO Gerador e um link temporário do .exe.

    É por aqui que o Gerador se atualiza sozinho: compara "versao" com a
    dele, baixa de "url" (vale poucos minutos; o token não sai do servidor)
    e confere "tamanho" e "sha256" antes de trocar o programa.
    """

    def get(self, request):
        try:
            link = gerador_apk.link_do_app("exe")
        except gerador_apk.ErroFonte as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
        resposta = Response({
            "versao": link["versao"],
            "arquivo": link["nome"],
            "tamanho": link["tamanho"],
            "sha256": link["sha256"],
            "url": link["url"],
            "publicado_em": link["atualizado"],
        })
        resposta["Cache-Control"] = "no-store"
        return resposta


class GeradorMotorAPI(_GeradorAPI):
    """Um link temporário de um MOTOR PRONTO do Godot (?arquivo=motor-…).

    O Gerador (2.1.6 em diante) baixa o motor já compilado e só troca a
    chave da máquina, em vez de compilar o Godot no PC. Ele confere o
    sha256 contra o que traz escrito nele mesmo. 404 = esse motor não está
    publicado: o Gerador tenta o endereço público e, sem ele, compila.
    """

    def get(self, request):
        arquivo = (request.query_params.get("arquivo") or "").strip()
        if not gerador_apk.nome_de_motor_valido(arquivo):
            return Response({"detail": "Diga qual motor (arquivo=motor-…)."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            link = gerador_apk.link_do_motor(arquivo)
        except gerador_apk.MotorNaoPublicado as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_404_NOT_FOUND)
        except gerador_apk.ErroFonte as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
        resposta = Response(link)
        resposta["Cache-Control"] = "no-store"
        return resposta


class GeradorLicencaCriarAPI(_GeradorAPI):
    """Lista as máquinas (GET) e gera o serial de UMA máquina nova (POST)."""

    def get(self, request):
        """A tabela de máquinas/seriais (para o app mostrar e para o painel).

        ?jogo= filtra por jogo; ?q= acha por serial, Nº, apelido ou
        estabelecimento; ?limite= (padrão 300, teto 1000). Traz a data do
        último APK/EXE montado de cada máquina, para o app mostrar certinho.
        """
        from django.db.models import OuterRef, Q, Subquery

        qs = LicencaMaquina.objects.select_related("estabelecimento").order_by("-criacao", "-id")
        jogo = (request.query_params.get("jogo") or "").strip()
        if jogo:
            qs = qs.filter(jogo_slug=jogo)
        q = (request.query_params.get("q") or "").strip()
        if q:
            serial = _serial_formatado(q)
            filtro = Q(apelido__icontains=q) | Q(estabelecimento__nome_estabelecimento__icontains=q)
            if serial:
                filtro |= Q(serial=serial)
            if q.isdigit() and len(q) <= 9:
                filtro |= Q(numero_maquina=int(q))
            qs = qs.filter(filtro)
        try:
            limite = min(max(int(request.query_params.get("limite", 300)), 1), 1000)
        except (TypeError, ValueError):
            limite = 300
        total = qs.count()
        ultimo = ApkGerado.objects.filter(licenca=OuterRef("pk")).order_by("-criado")
        qs = qs.annotate(
            _ultimo_apk=Subquery(ultimo.values("criado")[:1]),
            _ultimo_cripto=Subquery(ultimo.values("criptografado")[:1]),
            _ultima_variante=Subquery(ultimo.values("variante")[:1]),
        )[:limite]
        linhas = []
        for lic in qs:
            dado = _licenca_json(lic)
            dado["ultimo_apk"] = lic._ultimo_apk.isoformat() if lic._ultimo_apk else None
            dado["ultimo_apk_criptografado"] = bool(lic._ultimo_cripto)
            dado["ultima_variante"] = lic._ultima_variante or ""
            linhas.append(dado)
        return Response({"licencas": linhas, "total": total, "mostrando": len(linhas)})

    def post(self, request):
        slug = (request.data.get("jogo") or "").strip()
        if not gerador_apk.jogo_existe(slug):
            return Response({"detail": "Jogo desconhecido."}, status=status.HTTP_400_BAD_REQUEST)

        estab_nome = (request.data.get("estabelecimento") or "").strip()
        if not estab_nome:
            return Response({"detail": "Informe o nome do estabelecimento."}, status=status.HTTP_400_BAD_REQUEST)
        estab = Estabelecimentos.objects.filter(nome_estabelecimento__iexact=estab_nome).first()
        if estab is None:
            estab = Estabelecimentos.objects.create(nome_estabelecimento=estab_nome[:180])

        criadas = LicencaMaquina.criar_varias(quantidade=1, jogo_slug=slug, estabelecimento=estab)
        lic = criadas[0]
        apelido = (request.data.get("apelido") or "").strip()[:80]
        if apelido:
            lic.apelido = apelido
            LicencaMaquina.objects.filter(pk=lic.pk).update(apelido=apelido)
        # bulk_create não devolve a data de criação em todo banco: relê.
        lic = LicencaMaquina.objects.select_related("estabelecimento").get(pk=lic.pk)
        return Response(_licenca_json(lic), status=status.HTTP_201_CREATED)


class GeradorLicencaBuscarAPI(_GeradorAPI):
    """Acha uma máquina que já existe (para montar o APK de novo)."""

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        lic = None
        if q.isdigit() and len(q) <= 9:
            lic = (LicencaMaquina.objects.select_related("estabelecimento")
                   .filter(numero_maquina=int(q)).first())
        else:
            serial = _serial_formatado(q)
            if serial:
                lic = (LicencaMaquina.objects.select_related("estabelecimento")
                       .filter(serial=serial).first())
        if lic is None:
            return Response({"detail": "Nenhuma máquina com esse serial ou Nº."}, status=status.HTTP_404_NOT_FOUND)
        return Response(_licenca_json(lic))


class GeradorFonteAPI(_GeradorAPI):
    """O link (temporário) do zip do código de uma variante, no commit atual."""

    def post(self, request):
        variante = gerador_apk.variante_por_id(request.data.get("variante") or "")
        if variante is None:
            return Response({"detail": "Variante desconhecida."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            fonte = gerador_apk.link_da_fonte(variante)
        except gerador_apk.ErroFonte as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
        fonte["pasta"] = variante["pasta"]
        resposta = Response(fonte)
        resposta["Cache-Control"] = "no-store"
        return resposta


class GeradorCommitsAPI(_GeradorAPI):
    """O commit atual de todas as versões, numa resposta só (a conferência do Gerador).

    Com ela o Gerador sabe, sem baixar nada, o que já está em dia neste PC;
    o link de download (gerador/fonte/) só é pedido para o que mudou.
    """

    def get(self, request):
        resposta = Response(gerador_apk.commits_das_variantes())
        resposta["Cache-Control"] = "no-store"
        return resposta


class GeradorChaveAPI(_GeradorAPI):
    """A chave da criptografia. Só sai daqui, por HTTPS, para quem tem permissão."""

    def get(self, request):
        chave = gerador_apk.chave_cripto()
        if not chave:
            return Response(
                {"detail": "A chave da criptografia ainda não foi configurada no servidor "
                           "(variável GERADOR_CHAVE_CRIPTO, 64 caracteres hex)."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        resposta = Response({"chave": chave, "digital": gerador_apk.digital_da_chave(chave)})
        resposta["Cache-Control"] = "no-store"
        return resposta


class GeradorApkRegistrarAPI(_GeradorAPI):
    """Guarda no histórico o APK que o Gerador acabou de montar."""

    def post(self, request):
        dados = request.data
        try:
            licenca = LicencaMaquina.objects.get(pk=int(dados.get("licenca") or 0))
        except (TypeError, ValueError, LicencaMaquina.DoesNotExist):
            return Response({"detail": "Licença não encontrada."}, status=status.HTTP_400_BAD_REQUEST)
        variante = (dados.get("variante") or "").strip()
        # mesmo de jogo que acabou de ser ocultado: o que foi montado fica registrado
        if gerador_apk.variante_por_id(variante, incluir_ocultos=True) is None:
            return Response({"detail": "Variante desconhecida."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            tamanho = int(dados.get("tamanho")) if dados.get("tamanho") not in (None, "") else None
        except (TypeError, ValueError):
            tamanho = None
        registro = ApkGerado.objects.create(
            licenca=licenca,
            variante=variante,
            commit=str(dados.get("commit") or "")[:40],
            criptografado=bool(dados.get("criptografado")),
            digital_chave=str(dados.get("digital_chave") or "")[:16],
            sha256_apk=str(dados.get("sha256_apk") or "")[:64],
            tamanho=tamanho if tamanho and tamanho > 0 else None,
            usuario=request.user,
            computador=str(dados.get("computador") or "")[:120],
            versao_app=str(dados.get("versao_app") or "")[:20],
        )
        return Response({"id": registro.pk}, status=status.HTTP_201_CREATED)
