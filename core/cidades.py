"""As cidades do Brasil pelo nome, com acento, para os campos que completam sozinhos.

São os mesmos municípios de `core/dados/municipios_br.json` (que guarda a
coordenada e o nome já sem acento); aqui o nome vem como se escreve. Nada é
buscado fora do sistema.
"""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

from .mapa_estados import _sem_acento, uf_de

_ARQUIVO = Path(__file__).resolve().parent / "dados" / "municipios_nomes.json"


@lru_cache(maxsize=1)
def _nomes() -> dict:
    return json.loads(_ARQUIVO.read_text(encoding="utf-8"))["municipios"]


def chave(nome) -> str:
    """O nome para comparar: "embu guacu" acha Embu-Guaçu, e "doeste" ou "d oeste" acham d'Oeste."""
    limpo = re.sub(r"[^a-z0-9]+", " ", _sem_acento(str(nome or ""))).strip()
    return re.sub(r"\bd (?=[a-z])", "d", limpo)


@lru_cache(maxsize=1)
def _para_procurar() -> list:
    """[(nome sem acento, nome, UF)] do país inteiro, em ordem alfabética."""
    return sorted((chave(nome), nome, uf) for uf, nomes in _nomes().items() for nome in nomes)


def cidades_da_uf(estado) -> list:
    """Os nomes das cidades do estado ("SP" ou "São Paulo"), em ordem; vazio se não for um estado."""
    return _nomes().get(uf_de(estado), [])


def procurar(termo, limite=20) -> list:
    """[(cidade, UF)] do país inteiro. Quem começa com o que foi digitado vem antes de quem só contém."""
    texto = chave(termo)
    if len(texto) < 2:
        return []
    comeca, contem = [], []
    for nome_limpo, nome, uf in _para_procurar():
        if nome_limpo.startswith(texto):
            comeca.append((nome, uf))
        elif texto in nome_limpo:
            contem.append((nome, uf))
    return (comeca + contem)[:limite]
