# core/api/licenca_views.py
#
# A API que as MÁQUINAS DE ARCADE chamam para validar a licença do jogo
# (LEIA-ME-V10, seção 167).
#
#   POST /api/v1/licenca/validar/   -> valida o serial e amarra o aparelho
#   POST /api/v1/licenca/pulso/     -> "estou vivo" de uma máquina já ativa
#
# As duas são AllowAny (a máquina não tem conta). A proteção contra
# sondagem de serial é o cabeçalho X-App-Token, conferido contra o
# LICENCA_APP_TOKEN do ambiente -- SÓ quando essa variável está
# configurada (vazia: sem exigência, para não travar antes de o dono
# definir o token).
#
# A resposta de sucesso vem ASSINADA (HMAC-SHA256, com o LICENCA_SEGREDO
# do ambiente): o "carimbo" (hora + serial + aparelho) e a "assinatura"
# deixam o jogo confiar no que guardou offline e perceber servidor falso.

import hmac

from django.conf import settings
from django.utils import timezone as django_timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.models import ChaveLicenca, ContatoLicenca, LicencaMaquina
from core.registro_cadastro import ip_da_requisicao

from .serializer import LicencaValidarSerializer

# Quanto tempo o jogo pode confiar no cache offline sem falar com o
# servidor. Nunca passa do prazo da própria licença (liberado_ate).
VALIDADE_CACHE_SEG = int(getattr(settings, "LICENCA_VALIDADE_CACHE_SEG", 7 * 24 * 3600))


def _app_autorizado(request):
    """True se a chamada passou no X-App-Token (ou se nenhum token é exigido)."""
    esperado = (getattr(settings, "LICENCA_APP_TOKEN", "") or "").strip()
    if not esperado:
        return True
    enviado = (request.headers.get("X-App-Token") or "").strip()
    # compare_digest: comparação em tempo constante, não vaza o token pelo tempo
    return hmac.compare_digest(enviado, esperado)


def _registrar(licenca, serial, device, ip, resultado):
    """Grava o contato no histórico (nunca derruba a resposta se falhar)."""
    try:
        ContatoLicenca.objects.create(
            licenca=licenca, serial_tentado=serial[:32], device=device[:200],
            ip=ip, resultado=resultado,
        )
    except Exception:
        pass


def _validade_cache(licenca, agora):
    """Segundos que o jogo pode ficar offline: o padrão, limitado pelo prazo."""
    validade = VALIDADE_CACHE_SEG
    if licenca.liberado_ate:
        restante = int((licenca.liberado_ate - agora).total_seconds())
        validade = max(0, min(validade, restante))
    return validade


def _payload_sucesso(licenca, device, agora):
    """O corpo assinado da resposta de sucesso (validar e pulso usam o mesmo)."""
    carimbo = f"{int(agora.timestamp())}|{licenca.serial}|{device}"
    return {
        "valido": True,
        "serial": licenca.serial,
        "jogo": licenca.slug_do_jogo,
        "liberado_ate": licenca.liberado_ate.isoformat() if licenca.liberado_ate else None,
        "carimbo": carimbo,
        "assinatura": licenca.assinar(carimbo),
        # Assinatura assimétrica (RSA): o jogo público confere com a chave
        # pública, sem embutir segredo nenhum. O HMAC acima fica para o uso
        # interno. Mesmo carimbo das duas.
        "assinatura_rsa": ChaveLicenca.atual().assinar(carimbo),
        "validade_seg": _validade_cache(licenca, agora),
    }


class LicencaValidarAPI(APIView):
    """POST /api/v1/licenca/validar/ -- valida o serial e amarra o aparelho.

    Corpo: {serial, device, jogo?(slug), assinatura_apk?}. Devolve sempre
    JSON; as recusas de licença saem com 200 e {valido:false, motivo:...}
    para o jogo tratar sem precisar adivinhar pelo código HTTP.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        if not _app_autorizado(request):
            return Response({"valido": False, "motivo": "app_nao_autorizado"},
                            status=status.HTTP_403_FORBIDDEN)

        dados = LicencaValidarSerializer(data=request.data)
        if not dados.is_valid():
            return Response({"valido": False, "motivo": "dados_invalidos", "erros": dados.errors},
                            status=status.HTTP_400_BAD_REQUEST)

        serial = dados.validated_data["serial"]
        device = dados.validated_data["device"]
        slug = (dados.validated_data.get("jogo") or "").strip()
        ip, _ = ip_da_requisicao(request)

        licenca = (LicencaMaquina.objects
                   .select_related("jogo", "estabelecimento")
                   .filter(serial=serial).first())
        if licenca is None:
            _registrar(None, serial, device, ip, "nao_encontrado")
            return Response({"valido": False, "motivo": "nao_encontrado"})

        if slug and licenca.slug_do_jogo != slug:
            _registrar(licenca, serial, device, ip, "jogo_errado")
            return Response({"valido": False, "motivo": "jogo_errado"})

        if not licenca.esta_valida():
            if not licenca.liberado or not licenca.ativo:
                motivo = "bloqueado"
            else:
                motivo = "vencido"
            _registrar(licenca, serial, device, ip, motivo)
            return Response({"valido": False, "motivo": motivo})

        ok, motivo = licenca.validar_para(device)
        if not ok:
            _registrar(licenca, serial, device, ip, motivo)
            return Response({"valido": False, "motivo": motivo})

        # Guarda o último IP para o dono ver de relance na ficha (só quando há
        # IP resolvido, para não apagar um bom com None num acesso sem IP).
        if ip:
            licenca.ultimo_ip = ip
            licenca.save(update_fields=["ultimo_ip"])

        _registrar(licenca, serial, device, ip, "ok")
        return Response(_payload_sucesso(licenca, device, django_timezone.now()))


class LicencaPulsoAPI(APIView):
    """POST /api/v1/licenca/pulso/ -- "estou vivo" de uma máquina já ativa.

    Mesma proteção e corpo da validação, mas NÃO ativa pela primeira vez:
    a máquina precisa já estar amarrada ao aparelho. Atualiza o "último
    contato" e devolve um carimbo novo, para o jogo renovar o cache.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        if not _app_autorizado(request):
            return Response({"valido": False, "motivo": "app_nao_autorizado"},
                            status=status.HTTP_403_FORBIDDEN)

        dados = LicencaValidarSerializer(data=request.data)
        if not dados.is_valid():
            return Response({"valido": False, "motivo": "dados_invalidos", "erros": dados.errors},
                            status=status.HTTP_400_BAD_REQUEST)

        serial = dados.validated_data["serial"]
        device = dados.validated_data["device"]
        ip, _ = ip_da_requisicao(request)

        licenca = (LicencaMaquina.objects
                   .select_related("jogo", "estabelecimento")
                   .filter(serial=serial).first())
        if licenca is None:
            _registrar(None, serial, device, ip, "pulso_nao_encontrado")
            return Response({"valido": False, "motivo": "nao_encontrado"})

        if not licenca.esta_valida():
            motivo = "bloqueado" if (not licenca.liberado or not licenca.ativo) else "vencido"
            _registrar(licenca, serial, device, ip, f"pulso_{motivo}")
            return Response({"valido": False, "motivo": motivo})

        if not licenca.device:
            _registrar(licenca, serial, device, ip, "pulso_nao_ativada")
            return Response({"valido": False, "motivo": "nao_ativada"})

        if licenca.device != (device or "").strip():
            _registrar(licenca, serial, device, ip, "pulso_outro_aparelho")
            return Response({"valido": False, "motivo": "outro_aparelho"})

        agora = django_timezone.now()
        licenca.ultimo_contato = agora
        # O último IP vai no mesmo save (sem consulta a mais); só quando há IP
        # resolvido, para não apagar um bom com None num pulso sem IP.
        campos = ["ultimo_contato", "atualizado"]
        if ip:
            licenca.ultimo_ip = ip
            campos.append("ultimo_ip")
        licenca.save(update_fields=campos)
        _registrar(licenca, serial, device, ip, "pulso_ok")
        return Response(_payload_sucesso(licenca, device, agora))
