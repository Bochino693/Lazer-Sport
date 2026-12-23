"""O HISTÓRICO: guarda a forma original e as versões de um projeto 3D, ou de uma opção dele (LEIA-ME-V10, seção 205).

O QUE FICA GUARDADO
  original  a primeira planta com objetos. No projeto que já existia quando o
            Histórico chegou, é a que estava salva: ela é copiada antes de a
            primeira gravação passar por cima. Nunca é apagada.
  dia       como o projeto estava antes da primeira mudança do dia ("quando abriu
            hoje"). A de hoje não sai; as dos outros dias envelhecem com as demais.
  manual    a pessoa apertou Salvar. O salvamento automático não cria versão.
  antes     o que estava na tela quando a pessoa voltou para outra versão.
  outra     o que ficou de fora quando duas pessoas mexeram ao mesmo tempo.

SEM CÓPIA REPETIDA. A mesma planta (pela impressão digital do documento) só
existe uma vez no mesmo lugar: salvar de novo à mão a mesma planta só muda a
hora dela, e o começo do dia igual a uma versão guardada vira uma marca nela.

SEM ENCHER. Cabem MAXIMO versões por projeto e por opção; as mais velhas saem
primeiro.

SEM PESAR NO SALVAR. O automático roda a cada mexida: numa gravação comum aqui
entra UMA consulta curta. O documento antigo só é lido quando falta guardar a
original ou o começo do dia (no máximo uma vez por dia).
"""

from __future__ import annotations

import hashlib
import json
import logging
from dataclasses import dataclass, field

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from core.objetos_3d import tabela_pronta

from . import regras

log = logging.getLogger("sistema_interno.arquiteto.versoes")

#: Quantas versões ficam por projeto e por opção, contando a original.
MAXIMO = 30
#: O que o desenho de cima precisa de cada coisa (static/interno/arquiteto/planta.js).
DA_PLANTA = ("tipo", "area", "x", "z", "w", "d", "h", "r", "cor", "nx", "nz")
DO_BLOCO = ("t", "x", "z", "w", "d", "cor")
#: Acima disto o desenho pequeno vai sem os blocos de dentro: ninguém os vê, e a lista fica leve.
MAX_BLOCOS_NA_PLANTA = 700


@dataclass(frozen=True)
class Lugar:
    """De quem é a versão: o projeto ou uma opção dele."""

    projeto: int
    opcao: int | None = None

    def versoes(self):
        from ..models import VersaoDoProjeto

        return VersaoDoProjeto.objects.filter(projeto_id=self.projeto, opcao_id=self.opcao)

    def salvo(self):
        """A linha onde a planta deste lugar mora: o projeto ou a opção."""
        from ..models import OpcaoDoProjeto, ProjetoArquiteto

        if self.opcao:
            return OpcaoDoProjeto.objects.filter(pk=self.opcao, projeto_id=self.projeto, ativo=True)
        return ProjetoArquiteto.objects.filter(pk=self.projeto)

    def ler(self, *, travar=False, **filtros):
        """{dados, edicao, atualizado, quem} do que está salvo agora, ou None."""
        linhas = self.salvo().filter(**filtros)
        if travar:
            linhas = linhas.select_for_update()
        quem = "criado_por_id" if self.opcao else "atualizado_por_id"
        linha = linhas.values("dados", "edicao", "atualizado", quem).first()
        if linha is None:
            return None
        # a opção não diz quem a salvou por último, só quem a guardou: depois da primeira mudança, fica sem nome
        quem_salvou = linha[quem] if not self.opcao or linha["edicao"] == 1 else None
        return {"dados": linha["dados"] or {}, "edicao": linha["edicao"], "atualizado": linha["atualizado"], "quem": quem_salvou}


@dataclass
class Falta:
    """O que esta gravação precisa guardar antes de passar por cima."""

    original: bool = False
    dia: bool = False
    antes: dict = field(default_factory=dict)


def pronta():
    from ..models import VersaoDoProjeto

    return tabela_pronta(VersaoDoProjeto)


def _igualar(v):
    """6.0 e 6 são a mesma medida: o navegador e o banco escrevem um ou outro."""
    if isinstance(v, dict):
        return {k: _igualar(q) for k, q in v.items()}
    if isinstance(v, (list, tuple)):
        return [_igualar(q) for q in v]
    return int(v) if isinstance(v, float) and v.is_integer() else v


def impressao(doc):
    """A impressão digital do documento: a ordem das chaves não conta, nem o 6.0 no lugar do 6."""
    return hashlib.sha256(json.dumps(_igualar(doc), sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def planta_de(doc):
    """O documento só com o que a miniatura desenha: sem adesivo, nota, nome nem dado de fábrica."""
    objetos = doc.get("objetos") or []
    com_blocos = sum(len(o.get("blocos") or []) for o in objetos) <= MAX_BLOCOS_NA_PLANTA
    saida = []
    for o in objetos:
        q = {k: o[k] for k in DA_PLANTA if k in o}
        if com_blocos and o.get("blocos"):
            q["blocos"] = [{k: b[k] for k in DO_BLOCO if k in b} for b in o["blocos"]]
        saida.append(q)
    return {"espaco": doc.get("espaco") or {}, "tema": doc.get("tema") or "selva", "objetos": saida}


def _resumo(doc):
    try:
        cheio = regras.resumo_do_documento(doc)
    except (KeyError, TypeError, ValueError):  # planta de um formato antigo: entra sem os números, nunca deixa de entrar
        return {}
    return {k: cheio[k] for k in ("area", "largura", "comprimento", "areas", "maquinas", "apoio", "tema")}


def _faltando(lugar, hoje):
    from ..models import VersaoDoProjeto

    ORIGINAL = VersaoDoProjeto.Tipo.ORIGINAL
    linhas = list(lugar.versoes().filter(Q(tipo=ORIGINAL) | Q(dia=hoje)).order_by().values_list("tipo", "dia", "quando"))
    original = next((q for q in linhas if q[0] == ORIGINAL), None)
    # o projeto que nasceu hoje começou o dia vazio: não há para onde voltar
    nasceu_hoje = original is not None and timezone.localdate(original[2]) == hoje
    return Falta(original=original is None, dia=not nasceu_hoje and not any(q[1] == hoje for q in linhas))


def antes_de_gravar(lugar, edicao):
    """O que falta guardar, com a planta que está salva (edição `edicao`) ainda inteira. None: nada falta."""
    if not pronta():
        return None
    hoje = timezone.localdate()
    falta = _faltando(lugar, hoje)
    if not falta.original and not falta.dia:
        return None
    # a linha fica presa até esta gravação valer: duas janelas juntas não fazem duas originais
    antes = lugar.ler(travar=True, edicao=edicao)
    if antes is None:
        return None  # outra pessoa já salvou por cima: esta gravação vai ser recusada
    falta = _faltando(lugar, hoje)
    falta.antes = antes
    return falta


def depois_de_gravar(lugar, falta, doc, quem, tipo=""):
    """Chamada com a gravação feita, na mesma transação: a original, o começo do dia e, se a pessoa pediu, esta versão."""
    from ..models import VersaoDoProjeto

    Tipo = VersaoDoProjeto.Tipo
    if falta is not None:
        antes, hoje = falta.antes, timezone.localdate()
        do_salvo = {"quando": antes["atualizado"], "quem_id": antes["quem"], "dia": hoje}
        if falta.original and antes["dados"].get("objetos"):
            # edição 1: a planta como o projeto (a cópia, a opção) nasceu; mais que isso, ele já existia antes do Histórico
            guardar(lugar, antes["dados"], Tipo.ORIGINAL, ja_existia=antes["edicao"] > 1, **do_salvo)
        elif falta.original and doc.get("objetos"):
            guardar(lugar, doc, Tipo.ORIGINAL, quem_id=quem.pk)
        elif falta.dia and not falta.original:
            guardar(lugar, antes["dados"], Tipo.DIA, **do_salvo)
    if tipo:
        guardar(lugar, doc, tipo, quem_id=quem.pk)


def guardar(lugar, doc, tipo, *, quem_id=None, quando=None, dia=None, ja_existia=False):
    """Põe uma versão no Histórico. A igual a uma que já está não entra de novo: devolve a que estava."""
    from ..models import VersaoDoProjeto

    Tipo = VersaoDoProjeto.Tipo
    quando = quando or timezone.now()
    digital = impressao(doc)
    igual = lugar.versoes().filter(impressao=digital).only("pk", "tipo", "quando").order_by("-quando", "-id").first()
    if igual is not None:
        mudancas = {}
        if dia:
            mudancas["dia"] = dia
        if tipo == Tipo.ORIGINAL:
            mudancas |= {"tipo": Tipo.ORIGINAL, "quando": quando, "criado_por_id": quem_id}
        elif tipo == Tipo.MANUAL and igual.tipo != Tipo.ORIGINAL:
            mudancas |= {"tipo": Tipo.MANUAL, "quando": quando, "criado_por_id": quem_id}
        if mudancas:
            lugar.versoes().filter(pk=igual.pk).update(**mudancas)
        return igual
    resumo = _resumo(doc)
    if ja_existia:
        resumo["ja_existia"] = True
    nova = VersaoDoProjeto.objects.create(
        projeto_id=lugar.projeto, opcao_id=lugar.opcao, tipo=tipo, dados=doc, planta=planta_de(doc), resumo=resumo,
        impressao=digital, quando=quando, dia=dia, criado_por_id=quem_id,
    )
    _tirar_as_velhas(lugar)
    return nova


def _tirar_as_velhas(lugar):
    from ..models import VersaoDoProjeto

    hoje = timezone.localdate()
    linhas = list(lugar.versoes().order_by("-quando", "-id").values_list("pk", "tipo", "dia"))
    if len(linhas) <= MAXIMO:
        return
    ficam = {pk for pk, tipo, dia in linhas if tipo == VersaoDoProjeto.Tipo.ORIGINAL or dia == hoje}
    podem_sair = [pk for pk, _tipo, _dia in linhas if pk not in ficam]
    VersaoDoProjeto.objects.filter(pk__in=podem_sair[max(0, MAXIMO - len(ficam)):]).delete()


def sem_atrapalhar(lugar, falta, doc, quem, tipo=""):
    """O mesmo `depois_de_gravar`, dentro da ação de salvar: se o Histórico falhar, a pessoa não perde o que estava gravando."""
    if not pronta():
        return False
    try:
        with transaction.atomic():
            depois_de_gravar(lugar, falta, doc, quem, tipo)
        return True
    except Exception:  # noqa: BLE001
        log.exception("o Histórico do projeto %s não guardou a versão", lugar.projeto)
        return False


def garantir_original(lugar, quem):
    """Quem abre o Histórico de um projeto antigo antes de mexer já acha a forma original dele."""
    from ..models import VersaoDoProjeto

    Tipo = VersaoDoProjeto.Tipo
    salvo = lugar.ler(travar=True)
    if salvo and salvo["dados"].get("objetos") and not lugar.versoes().filter(tipo=Tipo.ORIGINAL).exists():
        guardar(lugar, salvo["dados"], Tipo.ORIGINAL, quando=salvo["atualizado"], quem_id=salvo["quem"], dia=timezone.localdate(), ja_existia=salvo["edicao"] > 1)
    return salvo


__all__ = ["Falta", "Lugar", "MAXIMO", "antes_de_gravar", "depois_de_gravar", "garantir_original", "guardar", "impressao", "planta_de", "pronta", "sem_atrapalhar"]
