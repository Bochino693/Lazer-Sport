"""A chave "Aparece no site" do cadastro de brinquedos (LEIA-ME-V10, seção 176).

O brinquedo cadastrado de dentro do orçamento nasce com ativo=False (fora do
site: página, busca, API) e o cadastro do painel não tinha onde ligá-lo.
"""

import json
from decimal import Decimal

from django.core.cache import cache

from .models import Brinquedos
from .tests_brinquedos_adm_tela import AJAX, ROTA, Base


class ApareceNoSiteTests(Base):
    def setUp(self):
        super().setUp()
        self.fora = Brinquedos.objects.create(
            nome_brinquedo="Batman", descricao="Batman", avaliacao=Decimal("0"), voltz="220",
            imagem_brinquedo="brinquedos/batman.png", ativo=False,
        )

    def editar(self, brinquedo, **campos):
        dados = {
            "action": "save", "id": brinquedo.pk, "nome_brinquedo": brinquedo.nome_brinquedo,
            "descricao": brinquedo.descricao, "avaliacao": "0", "voltz": "220V", **campos,
        }
        resposta = self.client.post(ROTA, dados, **AJAX)
        self.assertEqual(resposta.status_code, 200, resposta.content[:300])
        brinquedo.refresh_from_db()
        return json.loads(resposta.content)

    def test_a_chave_esta_no_cadastro(self):
        html = self.abrir().content.decode()
        self.assertIn('id="toySite"', html)
        self.assertIn('name="ativo"', html)
        self.assertIn('name="ativo_enviado"', html)

    def test_o_cartao_avisa_quem_esta_fora_do_site(self):
        conteudo = self.conteudo(self.abrir())
        cartao = conteudo[conteudo.index(f'data-id="{self.fora.pk}"'):]
        cartao = cartao[:cartao.index("</article>")]
        self.assertIn("Fora do site", cartao)
        cartao_air = conteudo[conteudo.index(f'data-id="{self.air.pk}"'):]
        self.assertNotIn("Fora do site", cartao_air[:cartao_air.index("</article>")])

    def test_o_dado_do_cadastro_diz_se_aparece(self):
        html = self.abrir().content.decode()
        inicio = html.index('<script id="toysAdminData" type="application/json">') + len(
            '<script id="toysAdminData" type="application/json">')
        dados = {b["id"]: b for b in json.loads(html[inicio:html.index("</script>", inicio)])}
        self.assertFalse(dados[self.fora.pk]["ativo"])
        self.assertTrue(dados[self.air.pk]["ativo"])

    def test_ligar_poe_no_site(self):
        cache.clear()
        self.assertEqual(self.client.get(f"/brinquedo/{self.fora.pk}/").status_code, 404)
        self.editar(self.fora, ativo_enviado="1", ativo="on")
        self.assertTrue(self.fora.ativo)
        cache.clear()
        self.assertEqual(self.client.get(f"/brinquedo/{self.fora.pk}/").status_code, 200)

    def test_desligar_tira_do_site(self):
        self.editar(self.air, ativo_enviado="1")
        self.assertFalse(self.air.ativo)

    def test_sem_a_chave_no_envio_nada_muda(self):
        """Uma tela antiga (sem o campo escondido) não tira nem põe nada no ar."""
        self.editar(self.air)
        self.assertTrue(self.air.ativo)
        self.editar(self.fora)
        self.assertFalse(self.fora.ativo)

    def test_o_novo_nasce_no_site(self):
        from .tests_brinquedos_adm_tela import foto

        dados = json.loads(self.salvar(imagem_perfil=foto(), ativo_enviado="1", ativo="on").content)
        self.assertTrue(Brinquedos.objects.get(pk=dados["id"]).ativo)
