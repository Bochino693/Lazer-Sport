# core/api/gerador_views.py
#
# A API do GERADOR DE APK (o programa de Windows da pasta gerador_apk/).
#
# O Gerador entra com o mesmo login do site (POST /api/v1/auth/login/, que
# já tem o freio de senha errada) e recebe o token. Daí para frente, tudo
# aqui exige esse token E a permissão de usar o Gerador: superadministrador
# ou quem o dono liberou ("Pode usar o Gerador de APK", core.gerar_apk).
#
#   GET  /api/v1/gerador/eu/               quem sou e o que o site já tem configurado
#   GET  /api/v1/gerador/jogos/            os jogos e as variantes de montagem
#   POST /api/v1/gerador/licencas/         gera o serial de UMA máquina nova
#   GET  /api/v1/gerador/licencas/buscar/  acha uma máquina pelo serial ou pelo Nº
#   POST /api/v1/gerador/fonte/            link temporário do zip do código (GitHub)
#   GET  /api/v1/gerador/chave/            a chave da criptografia (nunca fica em disco no site)
#   POST /api/v1/gerador/apks/             registra o APK montado (histórico)

from django.conf import settings
from rest_framework import status
from rest_framework.authentication import TokenAuthentication
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from core import gerador_apk
from core.models import ApkGerado, Estabelecimentos, LicencaMaquina

#: A versão mais velha do Gerador que ainda conversa com esta API. Quando
#: a API mudar de um jeito incompatível, sobe aqui e o Gerador avisa para
#: baixar a versão nova.
VERSAO_MINIMA_APP = "1.0.0"


class PodeGerarAPK(BasePermission):
    message = (
        "Sua conta não tem permissão para usar o Gerador de APK. Peça ao dono para "
        "liberar a permissão “Pode usar o Gerador de APK” no seu usuário."
    )

    def has_permission(self, request, view):
        user = request.user
        if user is None or not user.is_authenticated or not user.is_active:
            return False
        return user.is_superuser or user.has_perm("core.gerar_apk")


class _GeradorAPI(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [PodeGerarAPK]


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
    """Confere o login e diz o que o site já tem pronto."""

    def get(self, request):
        user = request.user
        chave = gerador_apk.chave_cripto()
        return Response({
            "usuario": user.get_username(),
            "nome": user.get_full_name() or user.get_username(),
            "superusuario": user.is_superuser,
            "chave_configurada": bool(chave),
            "digital_chave": gerador_apk.digital_da_chave(chave),
            "github_configurado": gerador_apk.github_configurado(),
            "versao_minima_app": VERSAO_MINIMA_APP,
            "link_app": getattr(settings, "GERADOR_APP_URL", ""),
            "motores": list(gerador_apk.MOTORES),
        })


class GeradorJogosAPI(_GeradorAPI):
    def get(self, request):
        return Response({"jogos": gerador_apk.jogos_do_gerador()})


class GeradorLicencaCriarAPI(_GeradorAPI):
    """Gera o serial de UMA máquina nova (o mesmo que o modal do painel faz)."""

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
        variante = gerador_apk.VARIANTES_POR_ID.get((request.data.get("variante") or "").strip())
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
        if variante not in gerador_apk.VARIANTES_POR_ID:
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
