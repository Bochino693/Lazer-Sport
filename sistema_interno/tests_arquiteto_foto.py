"""A foto do projeto na lista acompanha o projeto (LEIA-ME-V10, seção 211).

O que se garante: a foto é a da última mudança, e a tela sabe quando ela ficou
velha; a de uma edição que já passou não entra; a que chega estragada não
apaga a boa nem passa por atual; trocar a foto não conta como mudança no
projeto; e o endereço dela na lista muda junto, para o navegador não mostrar a
guardada.
"""
import json
import re

from django.core.files.uploadedfile import SimpleUploadedFile

from .models import ProjetoArquiteto
from .tests_arquiteto import HOST, BaseArquiteto, documento, jpg


class FotoDoProjetoTests(BaseArquiteto):
    def atual(self):
        return ProjetoArquiteto.objects.get(pk=self.projeto.pk)

    def mandar(self, edicao=None, foto=None, **mais):
        return self.enviar("capa", {"edicao": self.atual().edicao if edicao is None else edicao, "capa": foto or jpg()}, **mais)

    def salvar(self):
        doc = documento(tema="selva")
        return self.enviar("salvar", {"dados": json.dumps(doc), "resumo": json.dumps({"area": 96}), "edicao": self.atual().edicao})

    def em_dia(self):
        self.client.force_login(self.chefe)
        html = self.client.get(f"/arquiteto/{self.projeto.pk}/", HTTP_HOST=HOST).content.decode()
        return json.loads(re.search(r'"capa_em_dia": (true|false)', html)[1])

    def na_lista(self):
        self.client.force_login(self.chefe)
        html = self.client.get("/arquiteto/", HTTP_HOST=HOST).content.decode()
        achou = re.search(rf'src="(/arquiteto/{self.projeto.pk}/[^"]*\?v=[^"]+)"', html)
        return achou and achou[1]

    def test_o_projeto_sem_foto_ganha_a_dele(self):
        self.assertFalse(self.em_dia())
        self.assertIsNone(self.na_lista())
        self.assertEqual(self.mandar().status_code, 200)
        self.assertTrue(self.em_dia())
        self.assertTrue(self.na_lista())

    def test_depois_de_mudar_a_foto_esta_velha_e_a_nova_troca_o_endereco(self):
        self.mandar()
        antes, endereco = self.atual(), self.na_lista()
        self.assertEqual(self.salvar().status_code, 200)
        self.assertFalse(self.em_dia(), "o projeto mudou e a foto passou por atual")
        self.assertEqual(self.mandar(foto=jpg((20, 90, 200))).status_code, 200)
        agora = self.atual()
        self.assertTrue(self.em_dia())
        self.assertNotEqual(self.na_lista(), endereco)
        self.assertNotEqual(agora.capa.name, antes.capa.name)
        self.assertFalse(antes.capa.storage.exists(antes.capa.name), "a foto velha ficou guardada")

    def test_a_foto_de_uma_edicao_que_passou_nao_entra(self):
        self.mandar()
        nome, velha = self.atual().capa.name, self.atual().edicao
        self.salvar()
        self.assertEqual(self.mandar(edicao=velha).status_code, 409)
        self.assertEqual(self.atual().capa.name, nome)
        self.assertFalse(self.em_dia())

    def test_a_foto_estragada_nao_apaga_a_boa_nem_passa_por_atual(self):
        self.mandar()
        nome = self.atual().capa.name
        self.salvar()
        self.assertEqual(self.mandar(foto=SimpleUploadedFile("capa.jpg", b"nada")).status_code, 400)
        self.assertEqual(self.enviar("capa", {"edicao": self.atual().edicao}).status_code, 400)
        self.assertEqual(self.atual().capa.name, nome)
        self.assertFalse(self.em_dia())

    def test_trocar_a_foto_nao_e_mudar_o_projeto(self):
        ProjetoArquiteto.objects.filter(pk=self.projeto.pk).update(revisao=1, mudou=False)
        antes = self.atual()
        self.mandar()
        agora = self.atual()
        self.assertEqual((agora.edicao, agora.mudou, agora.atualizado, agora.dados), (antes.edicao, False, antes.atualizado, antes.dados))

    def test_a_foto_nao_leva_embora_o_resumo(self):
        self.salvar()
        self.mandar()
        self.assertEqual(self.atual().resumo.get("area"), 96)
