"""Licença das máquinas de arcade (LEIA-ME-V10, seção 167).

Confere o modelo (geração de serial, validade, amarração ao aparelho,
assinatura HMAC), o comando `gerar_seriais`, e a API de validação/pulso
-- inclusive os casos que dão errado (serial que não existe, bloqueado,
vencido, jogo errado, outro aparelho, token de app).
"""

import base64
import hashlib
import hmac
import re
from datetime import timedelta
from io import StringIO

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from .models import (
    ALFABETO_SERIAL,
    ContatoLicenca,
    Estabelecimentos,
    JogoCadastrado,
    LicencaMaquina,
)

SEGREDO = "segredo-de-teste-123"
FORMATO = re.compile(r"^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$")


def _jogo(slug="corrida-maluca", nome="Corrida Maluca"):
    # 'capa' é obrigatória no modelo mas o teste não mexe no arquivo em si
    return JogoCadastrado.objects.create(nome=nome, slug=slug, capa="jogos/capas/x.png")


class SerialTests(TestCase):
    def test_formato_e_alfabeto(self):
        serial = LicencaMaquina._sortear_serial()
        self.assertTrue(FORMATO.match(serial), serial)
        so_letras = serial.replace("-", "")
        self.assertTrue(all(c in ALFABETO_SERIAL for c in so_letras))
        # alfabeto sem caracteres que confundem
        for proibido in "01OI":
            self.assertNotIn(proibido, ALFABETO_SERIAL)

    def test_gerar_serial_unico(self):
        jogo = _jogo()
        um = LicencaMaquina.objects.create(serial=LicencaMaquina.gerar_serial(), jogo=jogo)
        outro = LicencaMaquina.gerar_serial()
        self.assertNotEqual(um.serial, outro)

    def test_criar_varias_cria_n_unicas_em_poucas_consultas(self):
        jogo = _jogo()
        # 1 consulta para carregar os seriais que existem + 1 para o bulk_create.
        # (O TestCase roda dentro de uma transação: o SAVEPOINT que protege a
        # nova tentativa em caso de Nº repetido não é consulta ao banco de
        # verdade -- numa requisição normal ele nem existe.)
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        with CaptureQueriesContext(connection) as feitas:
            criadas = LicencaMaquina.criar_varias(jogo, 5)
        reais = [c["sql"] for c in feitas.captured_queries
                 if not c["sql"].upper().startswith(("SAVEPOINT", "RELEASE SAVEPOINT"))]
        self.assertEqual(len(reais), 2, reais)
        self.assertEqual(len(criadas), 5)
        self.assertEqual(LicencaMaquina.objects.count(), 5)
        self.assertEqual(len({c.serial for c in criadas}), 5)
        for c in criadas:
            self.assertTrue(FORMATO.match(c.serial))
            self.assertFalse(c.liberado)

    def test_criar_varias_liberadas_e_com_estabelecimento(self):
        jogo = _jogo()
        est = Estabelecimentos.objects.create(nome_estabelecimento="Parque Central")
        criadas = LicencaMaquina.criar_varias(jogo, 3, estabelecimento=est, liberado=True)
        self.assertEqual(len(criadas), 3)
        for c in criadas:
            c.refresh_from_db()
            self.assertTrue(c.liberado)
            self.assertEqual(c.estabelecimento_id, est.pk)


class ValidadeTests(TestCase):
    def setUp(self):
        self.jogo = _jogo()

    def _licenca(self, **kw):
        base = dict(serial=LicencaMaquina.gerar_serial(), jogo=self.jogo)
        base.update(kw)
        return LicencaMaquina.objects.create(**base)

    def test_esta_valida_regras(self):
        self.assertFalse(self._licenca(liberado=False).esta_valida())  # bloqueada
        self.assertTrue(self._licenca(liberado=True).esta_valida())  # sem prazo
        self.assertFalse(self._licenca(liberado=True, ativo=False).esta_valida())  # inativa
        futuro = timezone.now() + timedelta(days=1)
        self.assertTrue(self._licenca(liberado=True, liberado_ate=futuro).esta_valida())
        passado = timezone.now() - timedelta(minutes=1)
        self.assertFalse(self._licenca(liberado=True, liberado_ate=passado).esta_valida())

    def test_validar_para_amarra_e_recusa_outro(self):
        lic = self._licenca(liberado=True)
        ok, motivo = lic.validar_para("aparelho-A")
        self.assertTrue(ok)
        self.assertEqual(motivo, "ok")
        lic.refresh_from_db()
        self.assertEqual(lic.device, "aparelho-A")
        self.assertIsNotNone(lic.ativada_em)
        self.assertIsNotNone(lic.ultimo_contato)

        # aparelho diferente é recusado e não troca a amarração
        ok, motivo = lic.validar_para("aparelho-B")
        self.assertFalse(ok)
        self.assertEqual(motivo, "outro_aparelho")
        lic.refresh_from_db()
        self.assertEqual(lic.device, "aparelho-A")

    def test_validar_para_sem_device(self):
        lic = self._licenca(liberado=True)
        ok, motivo = lic.validar_para("")
        self.assertFalse(ok)
        self.assertEqual(motivo, "sem_device")

    def test_validar_para_mesmo_device_atualiza_contato(self):
        lic = self._licenca(liberado=True)
        lic.validar_para("aparelho-A")
        lic.refresh_from_db()
        primeiro = lic.ativada_em
        lic.validar_para("aparelho-A")
        lic.refresh_from_db()
        self.assertEqual(lic.ativada_em, primeiro)  # não reativa
        self.assertGreaterEqual(lic.ultimo_contato, primeiro)

    @override_settings(LICENCA_SEGREDO=SEGREDO)
    def test_assinar_hmac(self):
        lic = self._licenca(liberado=True)
        esperado = hmac.new(SEGREDO.encode(), b"ola mundo", hashlib.sha256).hexdigest()
        self.assertEqual(lic.assinar("ola mundo"), esperado)


class ComandoGerarSeriaisTests(TestCase):
    def test_imprime_os_seriais(self):
        jogo = _jogo()
        saida = StringIO()
        call_command("gerar_seriais", jogo.slug, "4", stdout=saida)
        texto = saida.getvalue()
        seriais = [lin.strip() for lin in texto.splitlines() if FORMATO.match(lin.strip())]
        self.assertEqual(len(seriais), 4)
        self.assertEqual(LicencaMaquina.objects.filter(jogo=jogo).count(), 4)
        # nascem bloqueadas
        self.assertFalse(LicencaMaquina.objects.filter(jogo=jogo, liberado=True).exists())

    def test_liberar_e_estabelecimento(self):
        jogo = _jogo()
        est = Estabelecimentos.objects.create(nome_estabelecimento="Shopping")
        call_command("gerar_seriais", jogo.slug, "2", "--estabelecimento", str(est.pk),
                     "--liberar", stdout=StringIO())
        qs = LicencaMaquina.objects.filter(jogo=jogo)
        self.assertEqual(qs.count(), 2)
        self.assertEqual(qs.filter(liberado=True, estabelecimento=est).count(), 2)

    def test_slug_desconhecido_falha(self):
        with self.assertRaises(CommandError):
            call_command("gerar_seriais", "nao-existe", "2", stdout=StringIO())


@override_settings(LICENCA_SEGREDO=SEGREDO)
class ApiValidarTests(TestCase):
    def setUp(self):
        self.jogo = _jogo()
        self.outro = _jogo(slug="outro-jogo", nome="Outro")
        self.url = reverse("api:licenca_validar")

    def _licenca(self, **kw):
        base = dict(serial=LicencaMaquina.gerar_serial(), jogo=self.jogo, liberado=True)
        base.update(kw)
        return LicencaMaquina.objects.create(**base)

    def _post(self, corpo, **extra):
        return self.client.post(self.url, data=corpo, content_type="application/json", **extra)

    def test_serial_inexistente(self):
        r = self._post({"serial": "AAAA-AAAA-AAAA-AAAA", "device": "d1"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json(), {"valido": False, "motivo": "nao_encontrado"})
        self.assertEqual(ContatoLicenca.objects.filter(resultado="nao_encontrado").count(), 1)

    def test_bloqueada(self):
        lic = self._licenca(liberado=False)
        r = self._post({"serial": lic.serial, "device": "d1"})
        self.assertEqual(r.json()["motivo"], "bloqueado")
        self.assertFalse(r.json()["valido"])

    def test_vencida(self):
        lic = self._licenca(liberado_ate=timezone.now() - timedelta(minutes=1))
        r = self._post({"serial": lic.serial, "device": "d1"})
        self.assertEqual(r.json()["motivo"], "vencido")

    def test_jogo_errado(self):
        lic = self._licenca()
        r = self._post({"serial": lic.serial, "device": "d1", "jogo": self.outro.slug})
        self.assertEqual(r.json()["motivo"], "jogo_errado")

    def test_sucesso_assina_e_amarra(self):
        lic = self._licenca()
        r = self._post({"serial": lic.serial.lower(), "device": "aparelho-1", "jogo": self.jogo.slug})
        dados = r.json()
        self.assertTrue(dados["valido"])
        self.assertEqual(dados["serial"], lic.serial)
        self.assertEqual(dados["jogo"], self.jogo.slug)
        # a assinatura confere com o segredo
        esperado = hmac.new(SEGREDO.encode(), dados["carimbo"].encode(), hashlib.sha256).hexdigest()
        self.assertEqual(dados["assinatura"], esperado)
        self.assertIn(lic.serial, dados["carimbo"])
        self.assertGreater(dados["validade_seg"], 0)
        # amarrou o aparelho e registrou o contato
        lic.refresh_from_db()
        self.assertEqual(lic.device, "aparelho-1")
        self.assertTrue(ContatoLicenca.objects.filter(licenca=lic, resultado="ok").exists())

    def test_outro_aparelho(self):
        lic = self._licenca()
        self._post({"serial": lic.serial, "device": "aparelho-1"})
        r = self._post({"serial": lic.serial, "device": "aparelho-2"})
        self.assertEqual(r.json()["motivo"], "outro_aparelho")

    def test_validade_limitada_pelo_prazo(self):
        lic = self._licenca(liberado_ate=timezone.now() + timedelta(hours=1))
        r = self._post({"serial": lic.serial, "device": "d1"})
        self.assertLessEqual(r.json()["validade_seg"], 3600)

    def test_corpo_invalido(self):
        r = self._post({"serial": "AAAA-AAAA-AAAA-AAAA"})  # sem device
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json()["motivo"], "dados_invalidos")

    def test_sucesso_grava_ultimo_ip(self):
        lic = self._licenca()
        r = self._post({"serial": lic.serial, "device": "aparelho-1"}, REMOTE_ADDR="203.0.113.7")
        self.assertTrue(r.json()["valido"])
        lic.refresh_from_db()
        self.assertEqual(lic.ultimo_ip, "203.0.113.7")

    def test_serial_inexistente_nao_grava_ip(self):
        # sem licença não há onde gravar: nenhuma fica com ultimo_ip
        lic = self._licenca()
        self._post({"serial": "AAAA-AAAA-AAAA-AAAA", "device": "d1"}, REMOTE_ADDR="203.0.113.7")
        lic.refresh_from_db()
        self.assertIsNone(lic.ultimo_ip)
        self.assertFalse(LicencaMaquina.objects.exclude(ultimo_ip=None).exists())

    def test_falha_nao_grava_ip(self):
        # validação que não dá certo (bloqueada) não grava o IP
        lic = self._licenca(liberado=False)
        self._post({"serial": lic.serial, "device": "d1"}, REMOTE_ADDR="203.0.113.7")
        lic.refresh_from_db()
        self.assertIsNone(lic.ultimo_ip)


@override_settings(LICENCA_SEGREDO=SEGREDO, LICENCA_APP_TOKEN="token-app")
class ApiTokenAppTests(TestCase):
    def setUp(self):
        self.jogo = _jogo()
        self.url = reverse("api:licenca_validar")
        self.lic = LicencaMaquina.objects.create(
            serial=LicencaMaquina.gerar_serial(), jogo=self.jogo, liberado=True,
        )

    def test_sem_token_recusa(self):
        r = self.client.post(self.url, data={"serial": self.lic.serial, "device": "d1"},
                             content_type="application/json")
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.json()["motivo"], "app_nao_autorizado")

    def test_token_errado_recusa(self):
        r = self.client.post(self.url, data={"serial": self.lic.serial, "device": "d1"},
                             content_type="application/json", HTTP_X_APP_TOKEN="errado")
        self.assertEqual(r.status_code, 403)

    def test_token_certo_passa(self):
        r = self.client.post(self.url, data={"serial": self.lic.serial, "device": "d1"},
                             content_type="application/json", HTTP_X_APP_TOKEN="token-app")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()["valido"])


@override_settings(LICENCA_SEGREDO=SEGREDO)
class ApiPulsoTests(TestCase):
    def setUp(self):
        self.jogo = _jogo()
        self.url = reverse("api:licenca_pulso")
        self.lic = LicencaMaquina.objects.create(
            serial=LicencaMaquina.gerar_serial(), jogo=self.jogo, liberado=True,
        )

    def _post(self, corpo):
        return self.client.post(self.url, data=corpo, content_type="application/json")

    def test_pulso_sem_ativacao(self):
        r = self._post({"serial": self.lic.serial, "device": "d1"})
        self.assertEqual(r.json()["motivo"], "nao_ativada")

    def test_pulso_apos_ativar(self):
        self.lic.validar_para("aparelho-1")
        r = self._post({"serial": self.lic.serial, "device": "aparelho-1"})
        self.assertTrue(r.json()["valido"])
        self.assertIn("assinatura", r.json())

    def test_pulso_outro_aparelho(self):
        self.lic.validar_para("aparelho-1")
        r = self._post({"serial": self.lic.serial, "device": "aparelho-2"})
        self.assertEqual(r.json()["motivo"], "outro_aparelho")

    def test_pulso_grava_ultimo_ip(self):
        self.lic.validar_para("aparelho-1")
        r = self.client.post(
            self.url, data={"serial": self.lic.serial, "device": "aparelho-1"},
            content_type="application/json", REMOTE_ADDR="198.51.100.9",
        )
        self.assertTrue(r.json()["valido"])
        self.lic.refresh_from_db()
        self.assertEqual(self.lic.ultimo_ip, "198.51.100.9")


@override_settings(LICENCA_SEGREDO=SEGREDO)
class AssinaturaRsaTests(TestCase):
    """A assinatura ASSIMÉTRICA (RSA) do carimbo: o jogo público confere com
    a chave pública, sem embutir segredo. O HMAC continua no payload."""

    def setUp(self):
        self.jogo = _jogo()
        self.url = reverse("api:licenca_validar")
        self.lic = LicencaMaquina.objects.create(
            serial=LicencaMaquina.gerar_serial(), jogo=self.jogo, liberado=True,
        )

    def test_atual_cria_so_uma_vez_e_separa_as_chaves(self):
        from .models import ChaveLicenca

        a = ChaveLicenca.atual()
        b = ChaveLicenca.atual()
        self.assertEqual(a.pk, b.pk)  # singleton
        self.assertEqual(ChaveLicenca.objects.count(), 1)
        self.assertIn("PRIVATE KEY", a.priv_pem)
        self.assertIn("PUBLIC KEY", a.pub_pem)
        self.assertNotIn("PRIVATE KEY", a.pub_pem)

    def test_carimbo_tem_assinatura_rsa_verificavel_pela_publica(self):
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import padding

        from .models import ChaveLicenca

        r = self.client.post(
            self.url, data={"serial": self.lic.serial, "device": "aparelho-1"},
            content_type="application/json",
        )
        dados = r.json()
        self.assertTrue(dados["valido"])
        # o HMAC (uso interno) continua no payload -- nada quebrou
        self.assertIn("assinatura", dados)
        # a assinatura assimétrica confere com a chave PÚBLICA (não lança = ok)
        self.assertIn("assinatura_rsa", dados)
        publica = serialization.load_pem_public_key(ChaveLicenca.atual().pub_pem.encode())
        publica.verify(
            base64.b64decode(dados["assinatura_rsa"]),
            dados["carimbo"].encode(),
            padding.PKCS1v15(),
            hashes.SHA256(),
        )

    def test_assinatura_rsa_nao_confere_carimbo_adulterado(self):
        from cryptography.exceptions import InvalidSignature
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import padding

        from .models import ChaveLicenca

        r = self.client.post(
            self.url, data={"serial": self.lic.serial, "device": "aparelho-1"},
            content_type="application/json",
        )
        dados = r.json()
        publica = serialization.load_pem_public_key(ChaveLicenca.atual().pub_pem.encode())
        with self.assertRaises(InvalidSignature):
            publica.verify(
                base64.b64decode(dados["assinatura_rsa"]),
                (dados["carimbo"] + "x").encode(),  # carimbo mexido
                padding.PKCS1v15(),
                hashes.SHA256(),
            )

    def test_command_imprime_so_a_publica(self):
        from .models import ChaveLicenca

        saida = StringIO()
        call_command("licenca_chave_publica", stdout=saida)
        texto = saida.getvalue()
        self.assertIn("BEGIN PUBLIC KEY", texto)
        self.assertNotIn("PRIVATE KEY", texto)  # a privada NUNCA sai no command
        self.assertIn(ChaveLicenca.atual().pub_pem.strip(), texto)


class AdminTests(TestCase):
    """O admin do dono: a lista, a tela de gerar seriais e as ações."""

    def setUp(self):
        from django.contrib.auth.models import User

        User.objects.create_superuser("dono", "dono@example.com", "senha-forte-123")
        self.client.login(username="dono", password="senha-forte-123")
        self.jogo = _jogo()

    def test_changelist_abre(self):
        LicencaMaquina.criar_varias(self.jogo, 3)
        r = self.client.get("/system/core/licencamaquina/")
        self.assertEqual(r.status_code, 200)

    def test_tela_gerar_seriais_cria(self):
        # dispara a ação sem nenhuma selecionada ainda não vale; cria uma antes
        base = LicencaMaquina.criar_varias(self.jogo, 1)[0]
        # 1) abre a tela intermediária
        r = self.client.post("/system/core/licencamaquina/", {
            "action": "acao_gerar_seriais",
            "_selected_action": [str(base.pk)],
        })
        self.assertEqual(r.status_code, 200)
        self.assertContains(r, "Gerar seriais")
        # 2) confirma o formulário -> cria 7 novas
        r = self.client.post("/system/core/licencamaquina/", {
            "action": "acao_gerar_seriais",
            "_selected_action": [str(base.pk)],
            "aplicar": "1",
            "jogo": str(self.jogo.pk),
            "quantidade": "7",
        }, follow=True)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(LicencaMaquina.objects.filter(jogo=self.jogo).count(), 1 + 7)

    def test_acao_liberar_e_bloquear(self):
        criadas = LicencaMaquina.criar_varias(self.jogo, 2)
        pks = [str(c.pk) for c in criadas]
        self.client.post("/system/core/licencamaquina/", {
            "action": "acao_liberar", "_selected_action": pks,
        })
        self.assertEqual(LicencaMaquina.objects.filter(liberado=True).count(), 2)
        self.client.post("/system/core/licencamaquina/", {
            "action": "acao_bloquear", "_selected_action": pks,
        })
        self.assertEqual(LicencaMaquina.objects.filter(liberado=True).count(), 0)
