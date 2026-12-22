"""O catálogo com as medidas (core/projeto3d.py), a saída do "Monte seu espaço" do site e os pedidos antigos no painel.

O que se garante: nenhuma página do site fala mais do montador, o endereço
antigo leva para a home e o pedido público não existe; a equipe comercial
continua vendo os pedidos que já tinham chegado, com o 3D refeito da
escolha. O arrumador (o JavaScript que põe tudo na planta na ficha antiga) é
conferido pelo node, com o catálogo de verdade.
"""

import io
import json
import shutil
import subprocess
import tempfile
from decimal import Decimal
from pathlib import Path

from django.contrib.auth.models import Group, User
from django.core.cache import cache
from django.test import TestCase, override_settings

from core import projeto3d
from core.models import Brinquedos, FotoDoEspaco, PedidoProjeto3D
from sistema_interno.permissoes import PRODUCAO, VENDAS

RAIZ = Path(__file__).resolve().parent
HOST = "interno.testserver"


def _escolha(**extra):
    return {
        "principal": {"tipo": "area", "area": "esportivo"},
        "areas": ["baby"],
        "itens": [],
        "estilo": "neon",
        "cor": "#22c55e",
        "semente": 7,
        **extra,
    }


def _jpeg(tamanho=(320, 240), cor=(30, 120, 200), com_lugar=False):
    """Uma foto JPEG de mentira; com_lugar grava no EXIF o GPS e o aparelho (o que não pode ficar guardado)."""
    from PIL import Image

    imagem = Image.new("RGB", tamanho, cor)
    saida = io.BytesIO()
    if com_lugar:
        exif = Image.Exif()
        exif[0x010F] = "Fabricante do Celular"  # Make
        exif[0x8825] = {1: "S", 2: (23.0, 33.0, 1.0)}  # GPSInfo
        imagem.save(saida, "JPEG", exif=exif.tobytes())
    else:
        imagem.save(saida, "JPEG")
    return saida.getvalue()


class SaiuDoSiteTests(TestCase):
    """O "Monte seu espaço" do cliente saiu do site a pedido do dono (LEIA-ME 191): projetar é só da fábrica."""

    def setUp(self):
        cache.clear()

    def test_nenhuma_pagina_fala_do_montador(self):
        for endereco in ("/", "/arena/", "/projetos/", "/brinquedos/", "/loja/"):
            resposta = self.client.get(endereco)
            self.assertEqual(resposta.status_code, 200, endereco)
            html = resposta.content.decode().lower()
            for marca in ("monte seu espaço", "monte o seu espaço", "monte seu projeto", "monte o seu projeto", "monte-seu-", "p3ddados", "site/projeto3d/", "abrir o montador"):
                self.assertNotIn(marca, html, f"{endereco} ainda fala do montador: {marca}")

    def test_o_endereco_antigo_leva_para_a_home_e_o_pedido_nao_existe(self):
        resposta = self.client.get("/monte-seu-projeto/")
        self.assertEqual((resposta.status_code, resposta["Location"]), (301, "/"))
        # quem ainda mandar para o pedido antigo cai no 404 da casa (que leva para a home): nada é gravado
        antigo = self.client.post("/monte-seu-projeto/pedir/", "{}", content_type="application/json")
        self.assertIn(antigo.status_code, (302, 404))
        self.assertFalse(PedidoProjeto3D.objects.exists())
        self.assertNotContains(self.client.get("/sitemap.xml"), "monte-seu")


class CatalogoTests(TestCase):
    def setUp(self):
        cache.clear()
        self.basquete = Brinquedos.objects.create(
            nome_brinquedo="Basquete Street", descricao="Máquina de basquete", valor_brinquedo=Decimal("9000"), avaliacao=5,
            altura_m=Decimal("2.7"), largura_m=Decimal("1.0"), profundidade_m=Decimal("2.4"),
        )

    def test_a_maquina_vem_com_a_medida_e_o_lugar_de_quem_joga(self):
        dados = projeto3d.catalogo()
        self.assertEqual(set(dados["areas"]), set(projeto3d.AREAS))
        basquete = next(i for i in dados["itens"] if i["nome"] == "Basquete Street")
        self.assertEqual((basquete["tipo"], basquete["parede"], basquete["medidas"], basquete["uso"]), ("maquina", True, [2.7, 1.0, 2.4], {"frente": 1.0}))
        # os brinquedos grandes (o brinquedão, o espaço pronto) vêm com a faixa de segurança
        grandes = [i for i in dados["itens"] if i["tipo"] == "grande"]
        self.assertTrue(grandes)
        self.assertTrue(all(i["uso"] == {"todos": 1.0} and not i["parede"] for i in grandes))
        self.assertTrue(any(i["area"] == "esportivo" for i in grandes))

    def test_um_trampolim_so_nao_e_o_trampolim_park(self):
        # o park é o sob medida (com os portes); a cama elástica e o trampolim de enterrada são brinquedos grandes
        dados = projeto3d.catalogo()
        enterrada = next(i for i in dados["itens"] if i["nome"] == "Trampolim de Enterrada")
        self.assertEqual((enterrada["tipo"], enterrada["area"]), ("grande", ""))
        self.assertIn("trampolim-enterrada.glb", enterrada["modelo"])
        park = dados["areas"]["trampolim"]
        self.assertEqual([p["chave"] for p in park["portes"]], ["compacto", "medio", "grande"])
        self.assertIn("enterrada", park["portes"][0]["componentes"])  # até o compacto tem a rampa com a cesta
        self.assertIn("trampolim_park", dados["areas"]["esportivo"]["portes"][1]["componentes"])
        self.assertEqual(dados["componentes"]["espuma"], "Piscina de espuma")


class FotosDoEspacoTests(TestCase):
    """core/fotos_do_espaco.py: a foto do lugar é conferida e regravada sem os dados do aparelho."""

    def test_regrava_menor_e_sem_o_lugar(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from PIL import Image

        from core.fotos_do_espaco import ImagemInvalida, cantos_da_foto, preparar_imagem

        pronta = preparar_imagem(SimpleUploadedFile("a.jpg", _jpeg((2400, 1200), com_lugar=True)), "espaco.jpg")
        with Image.open(io.BytesIO(pronta.read())) as imagem:
            self.assertEqual((imagem.format, imagem.size), ("JPEG", (1600, 800)))
            self.assertFalse(dict(imagem.getexif()))
        for ruim in (b"isto nao e imagem", b"%PDF-1.4"):
            with self.assertRaises(ImagemInvalida):
                preparar_imagem(SimpleUploadedFile("a.jpg", ruim), "x.jpg")
        self.assertEqual(cantos_da_foto(json.dumps(CANTOS)), CANTOS)
        for ruim in ("", "nao", "[]", '{"pontos": [[0,0]]}', '{"pontos": [[0,0],[1,1],[2,2],[99,0]]}'):
            self.assertEqual(cantos_da_foto(ruim), {})


CANTOS = {"pontos": [[0.26, 0.45], [0.74, 0.45], [0.97, 0.96], [0.03, 0.96]], "giro": 1, "frente": False}


@override_settings(ALLOWED_HOSTS=["interno.testserver", "testserver"])
class PainelTests(TestCase):
    def setUp(self):
        cache.clear()
        self.vendas = User.objects.create_user("vendedora", password="senha-segura", is_staff=True)
        self.vendas.groups.add(Group.objects.get_or_create(name=VENDAS)[0])
        self.pedido = PedidoProjeto3D.objects.create(
            nome="Marina Souza", whatsapp="11988887777", largura=Decimal("20"), comprimento=Decimal("15"),
            pe_direito=Decimal("4"), principal="Espaço esportivo kids (sob medida)", estilo="neon", cor="#22c55e",
            semente=7, escolhas=_escolha(), resumo={"coube": [{"nome": "Área baby", "qtd": "1"}],
                                                   "ficou_de_fora": [{"nome": "Touro", "motivo": "alto demais"}]},
        )

    def test_a_lista_e_a_ficha_com_o_3d(self):
        self.client.force_login(self.vendas)
        lista = self.client.get("/site/projetos-3d/", HTTP_HOST=HOST)
        self.assertEqual(lista.status_code, 200)
        self.assertContains(lista, "Marina Souza")
        self.assertContains(lista, "20 × 15 m, pé-direito 4 m")
        ficha = self.client.get(f"/site/projetos-3d/{self.pedido.pk}/", HTTP_HOST=HOST)
        self.assertEqual(ficha.status_code, 200)
        self.assertContains(ficha, 'data-modo="painel"')
        self.assertContains(ficha, 'id="p3dEstado"')
        self.assertContains(ficha, "wa.me/5511988887777")
        self.assertContains(ficha, "Touro</strong>: alto demais")
        self.assertNotContains(ficha, "data-pedir")
        estado = ficha.context["projeto_estado"]
        self.assertEqual(estado["espaco"], {"largura": 20.0, "comprimento": 15.0, "pe_direito": 4.0})
        self.assertEqual((estado["semente"], estado["estilo"]), (7, "neon"))

    def test_a_ficha_mostra_as_fotos_do_espaco(self):
        from django.core.files.base import ContentFile

        pasta = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, pasta, True)
        with override_settings(MEDIA_ROOT=pasta):
            foto = FotoDoEspaco(pedido=self.pedido, tipo="foto", cantos=CANTOS)
            foto.imagem.save("espaco-1.jpg", ContentFile(_jpeg()), save=True)
            montagem = FotoDoEspaco(pedido=self.pedido, tipo="montagem")
            montagem.imagem.save("projeto-na-foto-1.jpg", ContentFile(_jpeg()), save=True)
            self.client.force_login(self.vendas)
            ficha = self.client.get(f"/site/projetos-3d/{self.pedido.pk}/", HTTP_HOST=HOST)
        self.assertContains(ficha, "O espaço do cliente (1 foto)")
        self.assertContains(ficha, montagem.imagem.url)
        self.assertContains(ficha, 'id="p3dFotosDados"')
        self.assertContains(ficha, 'id="p3dFotosPasso"')
        self.assertContains(ficha, 'data-aba="fotos"')
        self.assertEqual(ficha.context["projeto_fotos"], [{"url": foto.imagem.url, "cantos": CANTOS}])
        self.assertEqual(ficha.context["fotos"][0]["montagem"], montagem)

    def test_a_ficha_tem_as_abas_sem_a_tela_cheia(self):
        self.client.force_login(self.vendas)
        ficha = self.client.get(f"/site/projetos-3d/{self.pedido.pk}/", HTTP_HOST=HOST).content.decode()
        self.assertIn('role="tablist"', ficha)
        self.assertIn("site/projeto3d/launcher.js", ficha)
        self.assertIn("O projeto do cliente", ficha)
        # sem a tela cheia, sem o fechar do app; sem fotos do cliente, sem a aba Fotos
        self.assertNotIn("data-p3d-launcher", ficha)
        self.assertNotIn("data-fechar-app", ficha)
        self.assertNotIn('data-aba="fotos"', ficha)
        self.assertIn("Passo 1 de 5", ficha)
        # o launcher vem antes do 3D: ele já ouve o primeiro "p3d:mudou"
        self.assertLess(ficha.index("site/projeto3d/launcher.js"), ficha.rindex("site/projeto3d/projeto3d.js"))

    def test_muda_a_situacao_e_anota(self):
        self.client.force_login(self.vendas)
        self.client.post(f"/site/projetos-3d/{self.pedido.pk}/", {"status": "conversa", "anotacao": "Ligar sexta"}, HTTP_HOST=HOST)
        self.pedido.refresh_from_db()
        self.assertEqual((self.pedido.status, self.pedido.anotacao), ("conversa", "Ligar sexta"))

    def test_so_a_equipe_comercial(self):
        producao = User.objects.create_user("producao", password="senha-segura", is_staff=True)
        producao.groups.add(Group.objects.get_or_create(name=PRODUCAO)[0])
        self.client.force_login(producao)
        self.assertNotEqual(self.client.get("/site/projetos-3d/", HTTP_HOST=HOST).status_code, 200)

    def test_o_sino_avisa_do_projeto_novo(self):
        from sistema_interno.avisos import coletar

        self.assertIn("projetos_3d", [a.chave for a in coletar(self.vendas)])
        self.pedido.status = "conversa"
        self.pedido.save()
        self.assertNotIn("projetos_3d", [a.chave for a in coletar(self.vendas)])


class FotoNodeTests(TestCase):
    """A conta da câmera da foto (JavaScript): core/tests_js/foto3d.mjs."""

    def test_a_camera_da_foto_confere(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("Sem node para rodar o JavaScript da foto")
        resultado = subprocess.run([node, str(RAIZ / "tests_js" / "foto3d.mjs")], capture_output=True, text=True, timeout=120)
        self.assertEqual(resultado.returncode, 0, resultado.stdout + resultado.stderr)


class ArrumadorTests(TestCase):
    """O arrumador (JavaScript) com o catálogo de verdade: core/tests_js/arrumador.mjs."""

    def test_o_arrumador_confere(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("Sem node para rodar o JavaScript do arrumador")
        Brinquedos.objects.create(nome_brinquedo="Fliperama Retrô", descricao="x", valor_brinquedo=Decimal("1"), avaliacao=5,
                                  altura_m=Decimal("1.7"), largura_m=Decimal("0.7"), profundidade_m=Decimal("0.8"))
        Brinquedos.objects.create(nome_brinquedo="Air Game Hockey", descricao="x", valor_brinquedo=Decimal("1"), avaliacao=5,
                                  altura_m=Decimal("1.0"), largura_m=Decimal("1.1"), profundidade_m=Decimal("2.1"))
        Brinquedos.objects.create(nome_brinquedo="Lazer Shot", descricao="x", valor_brinquedo=Decimal("1"), avaliacao=5,
                                  altura_m=Decimal("1.7"), largura_m=Decimal("0.7"), profundidade_m=Decimal("0.8"))
        with tempfile.TemporaryDirectory() as pasta:
            arquivo = Path(pasta) / "catalogo.json"
            arquivo.write_text(json.dumps(projeto3d.catalogo()))
            resultado = subprocess.run([node, str(RAIZ / "tests_js" / "arrumador.mjs"), str(arquivo)],
                                       capture_output=True, text=True, timeout=120)
            self.assertEqual(resultado.returncode, 0, resultado.stdout + resultado.stderr)
            # as ideias para o espaço (sugestoes.js), com o mesmo catálogo
            ideias = subprocess.run([node, str(RAIZ / "tests_js" / "sugestoes.mjs"), str(arquivo)],
                                    capture_output=True, text=True, timeout=180)
        self.assertEqual(ideias.returncode, 0, ideias.stdout + ideias.stderr)
