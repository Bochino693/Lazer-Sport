"""O SALVAR E O HISTÓRICO do editor de projetos 3D (LEIA-ME-V10, seção 205).

Entra por cima do editor (views_arquiteto_opcoes.EditorDoArquitetoView), igual
no projeto e numa opção aberta com ?opcao=<id>: cada opção tem o Histórico
dela. As ações:
  salvar      a de sempre; aqui guarda antes a forma original e, com `versao=manual` ou `antes`, esta versão;
  versoes     a lista do Histórico, leve;
  versao      a planta inteira de uma versão, para a tela voltar a ela;
  conflito    quando o projeto mudou em outro lugar: quem salvou, e guardar uma das duas plantas antes de escolher;
  copia       a cópia que ficou num aparelho sem internet já está salva aqui?

As regras (o que se guarda, o que sai) estão em arquiteto/versoes.py.
"""

from __future__ import annotations

from django.contrib.auth.models import User
from django.shortcuts import get_object_or_404
from django.utils import timezone

from . import views_arquiteto as base
from .arquiteto import regras, versoes
from .models import VersaoDoProjeto
from .utils import ErroDeFormulario
from .views_arquiteto_opcoes import EditorDoArquitetoView

Tipo = VersaoDoProjeto.Tipo
#: O que a tela pode pedir junto com o salvar.
DA_TELA = (Tipo.MANUAL, Tipo.ANTES)


def _iso(data):
    return timezone.localtime(data).isoformat(timespec="seconds") if data else ""


def _nome(quem):
    return (quem.get_full_name() or quem.username) if quem else ""


def _versao_json(v, digital, hoje):
    return {
        "id": v.pk, "tipo": v.tipo, "em": _iso(v.quando), "quem": _nome(v.criado_por), "resumo": v.resumo or {}, "planta": v.planta or {},
        "de_hoje": v.dia == hoje, "dia": v.dia.isoformat() if v.dia else "", "atual": v.impressao == digital,
    }


class HistoricoNoEditorMixin:
    """As ações do Histórico e o salvar que guarda antes de passar por cima."""

    def _lugar(self):
        return versoes.Lugar(self.pk, self._da_opcao())

    def _dados(self, request, projeto):
        dados = super()._dados(request, projeto)
        if self._da_opcao():
            salvo_em = self._lugar().salvo().values_list("atualizado", flat=True).first()
        else:
            salvo_em = projeto.atualizado
        return {**dados, "salvo_em": _iso(salvo_em), "tem_historico": versoes.pronta()}

    def _salvo_agora(self):
        """O que está salvo, ou 404: o projeto (ou a opção) pode ter saído enquanto a tela estava aberta."""
        salvo = self._lugar().ler()
        if salvo is None:
            get_object_or_404(self._lugar().salvo().only("pk"))
        return salvo

    def _exigir_historico(self):
        if not versoes.pronta():
            raise ErroDeFormulario("O Histórico ainda está sendo instalado. Tente de novo daqui a pouco.")

    # ------------------------------------------------------------ salvar
    def acao_salvar(self, request):
        lugar = self._lugar()
        edicao = int(regras.numero(request.POST.get("edicao"), 0, 2_000_000_000))
        falta = versoes.antes_de_gravar(lugar, edicao)
        resposta = super().acao_salvar(request)
        # a recusada (409) já desfez a transação: não se grava mais nada nela
        if resposta.status_code == 200:
            tipo = request.POST.get("versao")
            versoes.sem_atrapalhar(lugar, falta, request.documento_limpo, request.user, tipo if tipo in DA_TELA else "")
        return resposta

    # ------------------------------------------------------------ o Histórico
    def acao_versoes(self, request):
        self._exigir_historico()
        salvo = versoes.garantir_original(self._lugar(), request.user) or self._salvo_agora()
        digital, hoje = versoes.impressao(salvo["dados"]), timezone.localdate()
        lista = self._lugar().versoes().defer("dados").select_related("criado_por")
        return self.sucesso(request, "", versoes=[_versao_json(v, digital, hoje) for v in lista], cabem=versoes.MAXIMO)

    def acao_versao(self, request):
        """A planta inteira de uma versão. Nada muda aqui: quem volta é a tela, e ela salva como qualquer mudança."""
        self._exigir_historico()
        bruto = str(request.POST.get("versao") or "")
        versao = get_object_or_404(self._lugar().versoes().defer("planta"), pk=int(bruto) if bruto.isdigit() and len(bruto) < 16 else 0)
        # a imagem que foi apagada do projeto depois não volta com a planta
        doc = base._so_imagens_daqui(versao.dados, self.pk)
        return self.sucesso(request, "", documento=doc, criados=base._objetos_criados(base._refs_criadas(doc)))

    # ------------------------------------------------------------ duas janelas no mesmo projeto
    def acao_conflito(self, request):
        """fazer=ver: quem salvou a mais nova; `ficar_com_a_minha`: a mais nova vai para o Histórico e a tela pode salvar por cima; `abrir_a_nova`: a da tela é que vai."""
        fazer = request.POST.get("fazer")
        if fazer not in ("ver", "ficar_com_a_minha", "abrir_a_nova"):
            raise ErroDeFormulario("Ação inválida.")
        salvo = self._salvo_agora()
        quem = User.objects.filter(pk=salvo["quem"]).first() if salvo["quem"] else None
        if fazer != "ver" and versoes.pronta():
            if fazer == "ficar_com_a_minha":
                versoes.guardar(self._lugar(), salvo["dados"], Tipo.OUTRA, quando=salvo["atualizado"], quem_id=salvo["quem"])
            else:
                doc = base._so_imagens_daqui(base._documento(request)[0], self.pk)
                versoes.guardar(self._lugar(), doc, Tipo.OUTRA, quem_id=request.user.pk)
        return self.sucesso(request, "", edicao=salvo["edicao"], em=_iso(salvo["atualizado"]), quem="" if quem == request.user else _nome(quem), eu=quem == request.user)

    def acao_copia(self, request):
        """A planta que veio (a cópia do aparelho, ou a gravação que ficou sem resposta) é a que está salva?"""
        doc = base._so_imagens_daqui(base._documento(request)[0], self.pk)
        salvo = self._salvo_agora()
        return self.sucesso(request, "", igual=versoes.impressao(doc) == versoes.impressao(salvo["dados"]), edicao=salvo["edicao"], em=_iso(salvo["atualizado"]))


class EditorComHistoricoView(HistoricoNoEditorMixin, EditorDoArquitetoView):
    """O editor de projetos 3D, inteiro: o projeto, as opções, o orçamento e o Histórico."""


__all__ = ["EditorComHistoricoView", "HistoricoNoEditorMixin"]
