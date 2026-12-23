"""Onde moram as fotos do cliente e os PDFs do projeto de execução: o cofre do RH.

A foto do espaço de um cliente e o projeto dele não podem ter endereço
público. O armazenamento é o de `rh/armazenamento.py` (o nosso banco em
produção, em linha privada; pasta local fora do MEDIA no resto), numa pasta
própria ("arquiteto/"). `url()` levanta erro: o arquivo só sai pela view, que
confere a permissão (ou o link do passeio, para o que a equipe escolheu
mostrar ao cliente).
"""

from __future__ import annotations

import uuid
from pathlib import Path

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.utils.deconstruct import deconstructible

from rh.armazenamento import ArmazenamentoPrivado, ArquivoSemEnderecoPublico

EXTENSOES = (".jpg", ".jpeg", ".png", ".webp", ".pdf", ".mp4", ".webm", ".glb")


def pasta() -> Path:
    configurada = getattr(settings, "ARQUITETO_PRIVADO_DIR", "")
    return Path(configurada) if configurada else Path(settings.BASE_DIR) / "privado" / "arquiteto"


def caminho_do_arquivo(instancia, nome_arquivo):
    """Nome aleatório: nem o cliente nem o projeto no caminho."""
    extensao = "." + nome_arquivo.rsplit(".", 1)[-1].lower() if "." in (nome_arquivo or "") else ""
    aleatorio = uuid.uuid4().hex
    return f"arquiteto/{aleatorio[:2]}/{aleatorio}{extensao if extensao in EXTENSOES else '.bin'}"


class _Local(FileSystemStorage):
    def __init__(self):
        super().__init__(location=str(pasta()), base_url=None)

    def url(self, name):
        raise ArquivoSemEnderecoPublico("Arquivo do Arquiteto 3D não tem endereço: abra pela tela do projeto.")


@deconstructible(path="sistema_interno.arquiteto.armazenamento.ArmazenamentoDoArquiteto")
class ArmazenamentoDoArquiteto(ArmazenamentoPrivado):
    def _local(self):
        return _Local()

    def url(self, name):
        raise ArquivoSemEnderecoPublico("Arquivo do Arquiteto 3D não tem endereço: abra pela tela do projeto.")


cofre = ArmazenamentoDoArquiteto()
