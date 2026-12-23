"""“Gerar orçamento” dentro do editor do projeto 3D (LEIA-ME-V10, seção 204).

Uma ação só, `orcamento`, no projeto e em cada opção guardada:
  fazer=ver     o que entra (com o preço do cadastro ou "falta preencher"), o que já foi orçado e o link do cliente;
  fazer=criar   grava o rascunho com as linhas marcadas e devolve o endereço que abre a janela dele.

O que vai para a proposta sai do projeto GUARDADO, não do que a tela mandar:
a tela só diz quais linhas ficam (`linhas`), pela chave que o servidor deu.
"""

from __future__ import annotations

from django.shortcuts import get_object_or_404

from core.objetos_3d import tabela_pronta

from . import orcamento_do_projeto as svc
from .arquiteto import orcar, regras
from .models import AtividadeOrcamento, OpcaoDoProjeto, OrcamentoDoProjeto, ProjetoArquiteto
from .permissoes import capacidades
from .utils import ErroDeFormulario


class OrcamentoNoEditorMixin:
    """Entra por cima do editor (views_arquiteto_opcoes.EditorDoArquitetoView)."""

    def _dados(self, request, projeto):
        dados = super()._dados(request, projeto)
        pode = capacidades(request.user)["orcamentos_criar"] and tabela_pronta(OrcamentoDoProjeto)
        return {**dados, "pode_orcar": pode, "orcamentos": svc.existentes(projeto.pk, request.user) if pode else []}

    def _o_que_orcar(self, request, *, bloquear=False):
        """(projeto, opção ou None, documento, nome) do que a pessoa pediu para orçar."""
        projetos = ProjetoArquiteto.objects.select_for_update(of=("self",)) if bloquear else ProjetoArquiteto.objects
        bruto = str(request.POST.get("opcao") or self._da_opcao() or "")
        if not bruto:
            projeto = get_object_or_404(projetos.select_related("cliente").defer("conversa", "passeio_dados"), pk=self.pk)
            return projeto, None, projeto.dados, projeto.nome
        projeto = get_object_or_404(projetos.select_related("cliente").defer("dados", "conversa", "passeio_dados"), pk=self.pk)
        opcao = get_object_or_404(OpcaoDoProjeto.objects.defer("dados_no_link"), pk=int(bruto) if bruto.isdigit() and len(bruto) < 10 else 0, projeto_id=self.pk, ativo=True)
        return projeto, opcao, opcao.dados, opcao.nome

    def acao_orcamento(self, request):
        if not capacidades(request.user)["orcamentos_criar"]:
            raise ErroDeFormulario("Criar orçamento cabe ao Comercial.", status=403)
        if not tabela_pronta(OrcamentoDoProjeto):
            raise ErroDeFormulario("O orçamento do projeto ainda está sendo instalado. Tente de novo daqui a pouco.")
        fazer = request.POST.get("fazer")
        if fazer not in ("ver", "criar"):
            raise ErroDeFormulario("Ação inválida.")
        projeto, opcao, doc, nome = self._o_que_orcar(request, bloquear=fazer == "criar")
        if not (doc or {}).get("objetos"):
            raise ErroDeFormulario("O projeto está vazio: ponha pelo menos um brinquedo antes de gerar o orçamento.")
        from .views_arquiteto import _objetos_criados, _refs_criadas

        refs = _refs_criadas(doc)
        linhas = svc.com_preco(orcar.linhas(doc, regras.catalogo(), _objetos_criados(refs) if refs else {}))
        ja = svc.existentes(self.pk, request.user)
        deste = [o for o in ja if (o["opcao"] == opcao.pk if opcao else not o["de_opcao"])]
        if fazer == "ver":
            return self.sucesso(request, "", nome=nome, cliente=projeto.cliente_texto, no_cadastro=bool(projeto.cliente_id), linhas=[svc.linha_json(q) for q in linhas], orcamentos=ja, deste=deste)
        if deste and request.POST.get("outro") != "1":
            # o segundo toque, ou alguém da equipe que gerou enquanto esta janela estava aberta
            return self.erro(request, "Já existe um orçamento disto. Abra o que existe, ou confirme que quer outro.", status=409, orcamentos=ja, deste=deste, repetido=True)
        marcadas = {c for c in (request.POST.get("linhas") or "").split(",") if c}
        escolhidas = [q for q in linhas if q["chave"] in marcadas]
        if len(escolhidas) != len(marcadas):
            return self.erro(request, "O projeto mudou enquanto esta janela estava aberta. Abra de novo para ver o que entra.", status=409, conflito=True)
        orcamento = svc.criar(request.user, projeto, doc, escolhidas, nome=nome, opcao=opcao)
        from .views_gestao import registrar_atividade_orcamento

        registrar_atividade_orcamento(orcamento, request, AtividadeOrcamento.Tipo.CRIADO, resumo="Gerado do projeto 3D")
        faltam = sum(q["valor"] is None for q in escolhidas)
        recado = f"Rascunho {orcamento.pk} criado." + (f" Falta preencher o valor de {faltam} {'item' if faltam == 1 else 'itens'}." if faltam else "")
        return self.sucesso(request, recado, id=orcamento.pk, url=svc.janela_do(orcamento.pk), faltam=faltam, orcamentos=svc.existentes(self.pk, request.user))


__all__ = ["OrcamentoNoEditorMixin"]
