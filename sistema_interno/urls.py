from django.urls import path

from core.views import (
    BannerAdminView,
    BannerDeleteView,
    BrinquedoAdmin,
    ClienteAdminView,
    ComboAdminView,
    CupomAdminView,
    DashboardAdminView,
    EventoAdminView,
    EstatisticasGeraisView,
    NovaCategoria,
    NovaTag,
    ProjetoAdminView,
    PromocaoAdminView,
    UserAdminView,
)
from core.arquivos_no_banco import midia_no_banco
from core.views_gestao_produtos import EngajamentoAdminView, PecaAdminView
from core.views_analises import (
    AnalisesView, AtividadeView, CompararView, DetalheView, ItensParaCompararView, PresencaAgoraView, QuadrosView,
)
from contas.views import SegurancaContasView

from .permissoes import CRIACAO, GESTAO, VENDAS

from .views import (
    BuscaClientesEstoqueView,
    DashboardEstoqueView,
    EstoqueInnerView,
    HomeInnerView,
    LembrarClienteView,
    LoginInternoView,
    LogoutInnerView,
    MinhaContaView,
    ManutencaoInnerView,
    MateriaisInnerView,
    MovimentacoesInnerView,
    PedidosView,
    MetricasDeVendasView,
    VendasView,
)
from .views_app import manifesto, service_worker
from .views_avisos import EstadoAvisosView, InscricaoPushView
from .views_avisos_app import AvisosDoAplicativoView
from .views_resolver_avisos import ResolverAvisoView
from .views_acessos import AvaliacaoSetoresInnerView, UsuariosEquipeInnerView
from .views_estatisticas import EstatisticasView
from .views_etiquetas import EtiquetasInnerView
from .views_funil import (
    AndamentoPedidoView,
    EnvioPedidoView,
    EtiquetasDaOrigemView,
    EtiquetasImpressaoView,
    PrazoProducaoView,
)
from .views_montagem import ListaMontagemView
from .views_notas_entrada import ArquivoNotaEntradaView, NotaEntradaView, NotasEntradaView
from .views_transportadoras import TransportadorasInnerView
from .views_dados_contrato import DadosContratoInnerView
from .views_assinaturas import AssinaturasInnerView, ViaDoContratoDoPedidoView
from .views_adendo import (
    AdendoInnerView,
    EstadoAdendoView,
    GerarAdendoView,
    LinkAdendoView,
    ViaAdendoView,
)
from .views_etapas import EtapasDoOrcamentoView
from .views_assinatura_os import (
    AssinaturaOSInnerView,
    EstadoAssinaturaOSView,
    LinkAssinaturaOSView,
    ViaAssinaturaOSView,
)
from .views_documento_assinatura import (
    DocumentoAssinaturaInnerView,
    EstadoDocumentoAssinaturaView,
    LinkDocumentoAssinaturaView,
    ViaDocumentoAssinaturaInnerView,
)
from .views_clientes import (
    ClientesInnerView,
    ConsultaCepInnerView,
    DossieClienteView,
)
from .views_campanhas import (
    AcionarWhatsAppCampanhaView,
    CampanhaDetalheView,
    CampanhasInnerView,
    CriarCampanhaView,
    OfertasDisponiveisView,
    PrepararCampanhaView,
)
from .views_gestao import (
    AtualizarEtapaProducaoView,
    BuscaClientesOrcamentoView,
    BuscaItensOrcamentoView,
    BuscaItensOrdemServicoView,
    EstadoOrcamentosView,
    FinanceiroInnerView,
    GuiasProducaoView,
    MinhaProducaoView,
    OrcamentosInnerView,
    OrcamentoPreviaInnerView,
    OrdemProducaoDetalheView,
    OrdensProducaoView,
    ProdutosProducaoView,
)
from .views_importacao import (
    ClienteImportadoView,
    ConferirImportacaoView,
    ImportacaoConcluidaView,
    ImportarOrcamentoWordView,
)
from .views_jogos import JogoGerarApkView, JogoGerarExeView, JogosInnerView
from .views_jogos_vivo import JogosAoVivoView
from .views_licencas import GeradorBaixarInnerView, LicencaFichaInnerView, LicencasInnerView
from .views_recompensas_jogos import RecompensasJogosView
from .views_objetos_3d import Objetos3DInnerView
from .views_montar_3d import MontarTresDView
from .views_arquiteto import (
    ArquitetoView, ArquivoArquitetoView, CapaArquitetoView, PdfArquitetoView,
    FilaDoObjeto3DView, ObjetoGuardadoView, ProgramaArquitetoView, ProjetoProducaoView, ProjetosProducaoView, manifesto_arquiteto,
)
from .views_arquiteto_cliente import CidadesArquitetoView
from .views_arquiteto_opcoes import OpcaoFotoArquitetoView
from .views_arquiteto_versoes import EditorComHistoricoView
from .views_pedidos_projeto3d import PedidoProjeto3DView, PedidosProjeto3DView
from .views_restaurar_fotos import RestaurarFotosView
from .views_site import LinkSitePublicoView
from .views_ordens_servico import (
    OrdemServicoPreviaInnerView,
    OrdensServicoInnerView,
)
from .views_importacao_os import (
    ArquivoDocumentoOSView,
    DocumentoOSView,
    DocumentosDaOrdemView,
    ImportarDocumentosOSView,
)


handler404 = "sistema_interno.resiliencia.pagina_interna_nao_encontrada"
handler500 = "sistema_interno.resiliencia.erro_interno"


def por_funcoes(view_class, *funcoes, somente_super=False):
    """Especializa as views reaproveitadas sem duplicar seus CRUDs."""
    protegida = type(
        f"{view_class.__name__}Interna",
        (view_class,),
        {
            "funcoes_necessarias": funcoes,
            "superusuario_necessario": somente_super,
            "__module__": __name__,
        },
    )
    return protegida.as_view()

urlpatterns = [
    path('', HomeInnerView.as_view(), name='home_inner'),
    # as fotos guardadas no banco (seção 130) também neste endereço
    path('midia/banco/<path:caminho>', midia_no_banco, name='midia_no_banco'),
    # o dono restaura as fotos de uma exportação do Cloudinary (seção 130)
    path('restaurar-fotos/', RestaurarFotosView.as_view(), name='restaurar_fotos'),
    # O atalho da fila de urgências: lembrar o cliente sem sair da tela.
    path(
        'orcamentos/<int:pk>/lembrar/',
        LembrarClienteView.as_view(),
        name='lembrar_cliente',
    ),

    # ---------------- estoque de materiais ----------------
    path('stock/', EstoqueInnerView.as_view(), name='stock'),
    path('estoque/', EstoqueInnerView.as_view(), name='estoque_inner'),
    path('estoque/materiais/', MateriaisInnerView.as_view(), name='materiais_inner'),
    path('estoque/movimentacoes/', MovimentacoesInnerView.as_view(), name='movimentacoes_inner'),
    path('estoque/clientes/buscar/', BuscaClientesEstoqueView.as_view(), name='buscar_clientes_estoque'),
    path('estoque/dashboard/', DashboardEstoqueView.as_view(), name='dashboard_estoque'),
    # A entrada de nota fiscal (seção 115): o Financeiro lança, a Produção vê.
    path('estoque/notas/', NotasEntradaView.as_view(), name='notas_entrada'),
    path('estoque/notas/<int:pk>/', NotaEntradaView.as_view(), name='nota_entrada'),
    path('estoque/notas/<int:pk>/arquivo/', ArquivoNotaEntradaView.as_view(), name='nota_entrada_arquivo'),

    # ---------------- financeiro ----------------
    path('financeiro/', FinanceiroInnerView.as_view(), name='financeiro_inner'),

    # ---------------- catálogo e presença digital ----------------
    # Os CRUDs maduros do antigo /adm são reaproveitados, mas agora vivem
    # no mesmo aplicativo e obedecem à função Criação e site.
    path('site/brinquedos/', por_funcoes(BrinquedoAdmin, CRIACAO), name='brinquedos_admin'),
    path('site/categorias/nova/', por_funcoes(NovaCategoria, CRIACAO), name='categoria_new'),
    path('site/tags/nova/', por_funcoes(NovaTag, CRIACAO), name='tag_new'),
    path('site/combos/', por_funcoes(ComboAdminView, CRIACAO), name='combos_admin'),
    path('site/promocoes/', por_funcoes(PromocaoAdminView, CRIACAO), name='promocoes_admin'),
    path('site/eventos/', por_funcoes(EventoAdminView, CRIACAO), name='eventos_admin'),
    path('site/projetos/', por_funcoes(ProjetoAdminView, CRIACAO), name='projetos_admin'),
    path('site/cupons/', por_funcoes(CupomAdminView, CRIACAO, GESTAO), name='cupons_admin'),
    path('site/campanhas/', CampanhasInnerView.as_view(), name='campanhas_inner'),
    path('site/campanhas/ofertas/', OfertasDisponiveisView.as_view(), name='campanha_ofertas'),
    path('site/campanhas/preparar/', PrepararCampanhaView.as_view(), name='campanha_preparar'),
    path('site/campanhas/criar/', CriarCampanhaView.as_view(), name='campanha_criar'),
    path(
        'site/campanhas/<uuid:token>/',
        CampanhaDetalheView.as_view(),
        name='campanha_detalhe',
    ),
    path(
        'site/campanhas/<uuid:token>/whatsapp/<uuid:entrega_token>/',
        AcionarWhatsAppCampanhaView.as_view(),
        name='campanha_whatsapp',
    ),
    path('site/pecas/', por_funcoes(PecaAdminView, CRIACAO), name='pecas_admin'),
    path('site/banners/', por_funcoes(BannerAdminView, CRIACAO), name='banner_adm'),
    path(
        'site/banners/excluir/<int:pk>/',
        por_funcoes(BannerDeleteView, CRIACAO),
        name='banner_delete',
    ),
    path('site/engajamento/', por_funcoes(EngajamentoAdminView, CRIACAO, GESTAO), name='engajamento_admin'),
    # Os jogos que rodam dentro do site: só o superadministrador (a view
    # já exige; a rota não passa por por_funcoes de propósito).
    path('site/jogos/', JogosInnerView.as_view(), name='jogos_inner'),
    # Licenças das máquinas (o serial e o APK de cada máquina): só o
    # superadministrador (a view já exige; a rota não passa por por_funcoes).
    path('site/licencas/', LicencasInnerView.as_view(), name='licencas_inner'),
    # A ficha de cada máquina é uma tela DESTE painel (antes abria o admin do Django).
    path('site/licencas/<int:pk>/', LicencaFichaInnerView.as_view(), name='licenca_ficha_inner'),
    # O download do próprio Gerador (o programa de Windows): só o
    # superadministrador logado; o arquivo vem da release do app-generator
    # no GitHub (que pode ser privada) por link temporário
    # (views_licencas.GeradorBaixarInnerView).
    path('site/licencas/gerador/', GeradorBaixarInnerView.as_view(), name='gerador_baixar_inner'),
    path('site/licencas/gerador/zip/', GeradorBaixarInnerView.as_view(), {'arquivo': 'zip'},
         name='gerador_baixar_zip_inner'),
    path('site/jogos/ao-vivo/', JogosAoVivoView.as_view(), name='jogos_ao_vivo'),
    # anúncios e presentes dos jogos (LEIA-ME-V10, seção 153): a Gestão e o dono (a view cobra a função)
    path('site/recompensas-jogos/', RecompensasJogosView.as_view(), name='recompensas_jogos'),
    path('site/jogos/<int:pk>/apk/', JogoGerarApkView.as_view(), name='jogo_gerar_apk'),
    path('site/jogos/<int:pk>/exe/', JogoGerarExeView.as_view(), name='jogo_gerar_exe'),
    path('site/objetos-3d/', Objetos3DInnerView.as_view(), name='objetos_3d_inner'),
    path('site/objetos-3d/montar/', MontarTresDView.as_view(), name='montar_3d_inner'),
    # O ARQUITETO 3D: os espaços que a fábrica projeta (LEIA-ME-V10, seção 192)
    path('arquiteto/', ArquitetoView.as_view(), name='arquiteto'),
    path('arquiteto/programa/', ProgramaArquitetoView.as_view(), name='arquiteto_programa'),
    path('arquiteto/cidades/', CidadesArquitetoView.as_view(), name='arquiteto_cidades'),
    path('arquiteto/app.webmanifest', manifesto_arquiteto, name='arquiteto_manifesto'),
    path('arquiteto/<int:pk>/', EditorComHistoricoView.as_view(), name='arquiteto_projeto'),
    path('arquiteto/opcoes/foto/<int:pk>/', OpcaoFotoArquitetoView.as_view(), name='arquiteto_opcao_foto'),
    path('arquiteto/<int:pk>/capa/', CapaArquitetoView.as_view(), name='arquiteto_capa'),
    path('arquiteto/arquivo/<int:pk>/', ArquivoArquitetoView.as_view(), name='arquiteto_arquivo'),
    path('arquiteto/objetos-3d/', FilaDoObjeto3DView.as_view(), name='arquiteto_fila_3d'),
    path('arquiteto/guardados/<int:pk>/<str:parte>', ObjetoGuardadoView.as_view(), name='arquiteto_guardado'),
    path('arquiteto/revisoes/<int:pk>/pdf/', PdfArquitetoView.as_view(), name='arquiteto_pdf'),
    # os pedidos do "Monte seu espaço", que saiu do site (LEIA-ME 192)
    path('site/projetos-3d/', PedidosProjeto3DView.as_view(), name='pedidos_projeto_3d'),
    path('site/projetos-3d/<int:pk>/', PedidoProjeto3DView.as_view(), name='pedido_projeto_3d'),
    # As análises gráficas e as fichas das telas de gestão (LEIA-ME-V10,
    # seção 76): JSON sob demanda, cada tipo com a permissão da sua tela
    # (core/analises_tipos.py).
    path('analises/<str:tipo>/', AnalisesView.as_view(), name='analises_json'),
    path('analises/<str:tipo>/quadros/', QuadrosView.as_view(), name='analises_quadros_json'),
    path('analises/<str:tipo>/comparar/', CompararView.as_view(), name='analises_comparar_json'),
    path('analises/<str:tipo>/itens/', ItensParaCompararView.as_view(), name='analises_itens_json'),
    # a tela que junta todos os assuntos (seção 195)
    path('estatisticas/', EstatisticasView.as_view(), name='estatisticas'),
    path('detalhes/<str:tipo>/<int:pk>/', DetalheView.as_view(), name='detalhe_json'),
    path('detalhes/<str:tipo>/<int:pk>/atividade/', AtividadeView.as_view(), name='detalhe_atividade_json'),
    # Quem está online agora (core/presenca.py): a equipe, para a barra de
    # cima de todo o painel; com ?contas=1, as contas todas, com a permissão
    # da tela Usuários.
    path('presenca/agora/', PresencaAgoraView.as_view(), name='presenca_agora_json'),
    path('site/indicadores/', por_funcoes(DashboardAdminView, CRIACAO, GESTAO), name='dashboards'),
    path('site/estatisticas/', por_funcoes(EstatisticasGeraisView, CRIACAO, GESTAO), name='estatisticas_gerais'),

    # Gestão de clientes públicos e contas fica visível ao superusuário;
    # os clientes comerciais do dia a dia continuam na tela Clientes.
    path('site/clientes-mapa/', por_funcoes(ClienteAdminView, VENDAS, GESTAO), name='clientes_admin'),
    path(
        'site/contas-clientes/',
        por_funcoes(UserAdminView, somente_super=True),
        name='clients',
    ),

    # Nomes usados pelos templates herdados. O destino sai do subdomínio
    # interno, sem misturar a sessão visual do aplicativo com a vitrine.
    path('abrir-site/', LinkSitePublicoView.as_view(), name='home'),
    path('abrir-site/loja/', LinkSitePublicoView.as_view(), {'tipo': 'loja'}, name='abrir_loja'),
    path('abrir-site/combo/<int:pk>/', LinkSitePublicoView.as_view(), {'tipo': 'combo'}, name='combo'),

    # ---------------- aplicativo instalável ----------------
    # Os dois respondem na raiz do subdomínio; ver views_app.py.
    path('manifest.webmanifest', manifesto, name='manifesto_interno'),
    path('sw.js', service_worker, name='service_worker_interno'),

    # ---------------- clientes ----------------
    path('clientes/', ClientesInnerView.as_view(), name='clientes_inner'),
    # O histórico do cliente é buscado quando alguém abre a ficha, e não
    # junto da lista: carregar orçamentos e O.S. de todos seria pagar por
    # dezenas de consultas que ninguém vai olhar.
    path(
        'clientes/<int:pk>/dossie/',
        DossieClienteView.as_view(),
        name='dossie_cliente',
    ),
    path(
        'clientes/consultar-cep/',
        ConsultaCepInnerView.as_view(),
        name='consultar_cep_inner',
    ),

    # ---------------- expedição ----------------
    # Etiqueta é papel: a tela monta, manda para a impressora e acabou.
    # Nada é gravado. Ver `views_etiquetas.py`.
    path('etiquetas/', EtiquetasInnerView.as_view(), name='etiquetas_inner'),
    # As etiquetas POR MÁQUINA de um pedido, orçamento ou venda: a ficha
    # que a folha de cópias desenha (JSON) e as folhas A4 para imprimir.
    # Também nada é gravado. Ver `views_funil.py` e LEIA-ME-V10, seção 89.
    path(
        'etiquetas/maquinas/<str:tipo>/<int:pk>/',
        EtiquetasDaOrigemView.as_view(),
        name='etiquetas_maquinas',
    ),
    path(
        'etiquetas/maquinas/<str:tipo>/<int:pk>/imprimir/',
        EtiquetasImpressaoView.as_view(),
        name='etiquetas_maquinas_imprimir',
    ),
    # O prazo de produção (dias úteis) de um pedido ou orçamento.
    path(
        'producao/prazo/<str:tipo>/<int:pk>/',
        PrazoProducaoView.as_view(),
        name='prazo_producao',
    ),

    # Transportadoras recomendadas: o frete saiu do site e o cliente
    # contrata. Ver `views_transportadoras.py`.
    path(
        'logistica/transportadoras/',
        TransportadorasInnerView.as_view(),
        name='transportadoras_inner',
    ),

    # ---------------- orçamentos ----------------
    path('orcamentos/', OrcamentosInnerView.as_view(), name='orcamentos_inner'),
    # As assinaturas dos clientes num lugar só, organizadas pelo objeto
    # (orçamento ou O.S.), para imprimir e baixar. Ver `views_assinaturas.py`
    # e LEIA-ME-V10, seção 137.
    path('assinaturas/', AssinaturasInnerView.as_view(), name='assinaturas_inner'),
    # a via do contrato de um pedido do site (seção 145): só leitura
    path('pedidos/<int:pk>/contrato/via/', ViaDoContratoDoPedidoView.as_view(), name='assinatura_pedido_via'),
    path(
        'orcamentos/<int:pk>/previa/',
        OrcamentoPreviaInnerView.as_view(),
        name='orcamento_previa_inner',
    ),
    # O ADENDO de um documento já assinado (LEIA-ME-V10, seção 172): gerar
    # pelo cartão do original, e a tela dele com o mesmo cartão e o mesmo
    # link único. Ver `views_adendo.py`.
    path('documentos/<int:pk>/adendo/', GerarAdendoView.as_view(), name='adendo_gerar'),
    path('adendos/<int:pk>/', AdendoInnerView.as_view(), name='adendo_inner'),
    path('adendos/<int:pk>/link/', LinkAdendoView.as_view(), name='adendo_link'),
    path('adendos/<int:pk>/estado/', EstadoAdendoView.as_view(), name='adendo_estado'),
    path('adendos/<int:pk>/via/', ViaAdendoView.as_view(), name='adendo_via'),

    # O documento para assinatura do orçamento pago: o cartão com o QR e o
    # link de 24 horas, o link novo, o estado (já assinou?) e a via em PDF.
    # Ver `views_documento_assinatura.py` e LEIA-ME-V10, seção 81.
    # A régua do pedido (as seis fases e o próximo passo), em HTML pronto,
    # para a janela do orçamento. Ver `etapas_do_pedido.py` e LEIA-ME-V10, seção 117.
    path(
        'orcamentos/<int:pk>/etapas/',
        EtapasDoOrcamentoView.as_view(),
        name='orcamento_etapas',
    ),
    path(
        'orcamentos/<int:pk>/documento/',
        DocumentoAssinaturaInnerView.as_view(),
        name='documento_assinatura_inner',
    ),
    path(
        'orcamentos/<int:pk>/documento/link/',
        LinkDocumentoAssinaturaView.as_view(),
        name='documento_assinatura_link',
    ),
    path(
        'orcamentos/<int:pk>/documento/estado/',
        EstadoDocumentoAssinaturaView.as_view(),
        name='documento_assinatura_estado',
    ),
    path(
        'orcamentos/<int:pk>/documento/via/',
        ViaDocumentoAssinaturaInnerView.as_view(),
        name='documento_assinatura_via',
    ),
    # Os dados do VENDEDOR no contrato (o representante: nome, RG, endereço),
    # que o dono preenche -- sem eles o contrato não sai para assinatura.
    # Ver `views_dados_contrato.py` e LEIA-ME-V10, seção 109.
    path(
        'orcamentos/dados-do-contrato/',
        DadosContratoInnerView.as_view(),
        name='dados_contrato_inner',
    ),
    # O orçamento escrito no Word vira rascunho conferido: sobe o .docx,
    # confere campo por campo (com a fonte de cada valor) e cria. Ver
    # `views_importacao.py` e `importacao_word/`.
    path(
        'orcamentos/importar/',
        ImportarOrcamentoWordView.as_view(),
        name='importar_orcamento_word',
    ),
    path(
        'orcamentos/importar/concluido/<int:pk>/',
        ImportacaoConcluidaView.as_view(),
        name='importacao_concluida',
    ),
    path(
        'orcamentos/importar/cliente/<int:pk>/',
        ClienteImportadoView.as_view(),
        name='cliente_importado',
    ),
    path(
        'orcamentos/importar/<str:token>/',
        ConferirImportacaoView.as_view(),
        name='conferir_importacao_word',
    ),
    path(
        'orcamentos/itens/buscar/',
        BuscaItensOrcamentoView.as_view(),
        name='buscar_itens_orcamento',
    ),
    # A mesma busca, para quem monta a O.S. sem ter acesso a propostas.
    path(
        'ordens-servico/itens/buscar/',
        BuscaItensOrdemServicoView.as_view(),
        name='buscar_itens_ordem_servico',
    ),
    path(
        'orcamentos/clientes/buscar/',
        BuscaClientesOrcamentoView.as_view(),
        name='buscar_clientes_orcamento',
    ),
    # A situação de cada proposta, para a lista acompanhar a resposta do
    # cliente sem ninguém recarregar a tela.
    path(
        'orcamentos/estados/',
        EstadoOrcamentosView.as_view(),
        name='estados_orcamentos',
    ),

    # ---------------- ordens de serviço ----------------
    path(
        'ordens-servico/',
        OrdensServicoInnerView.as_view(),
        name='ordens_servico_inner',
    ),
    path(
        'ordens-servico/<int:pk>/previa/',
        OrdemServicoPreviaInnerView.as_view(),
        name='ordem_servico_previa_inner',
    ),
    # O automatizador: a equipe solta os documentos e a O.S. nasce sozinha
    # (LEIA-ME-V10, seção 122; `views_importacao_os.py`, `importacao_os/`).
    path(
        'ordens-servico/importar/',
        ImportarDocumentosOSView.as_view(),
        name='importar_documentos_os',
    ),
    path(
        'ordens-servico/importar/<int:pk>/',
        DocumentoOSView.as_view(),
        name='documento_importado_os',
    ),
    path(
        'ordens-servico/documentos/<int:pk>/arquivo/',
        ArquivoDocumentoOSView.as_view(),
        name='documento_ordem_servico_arquivo',
    ),
    path(
        'ordens-servico/<int:pk>/documentos/',
        DocumentosDaOrdemView.as_view(),
        name='documentos_da_ordem_servico',
    ),
    # A ORDEM DE SERVIÇO ASSINADA NO CELULAR (LEIA-ME-V10, seção 124): o
    # mesmo cartão do contrato (QR, link de 24 horas, estado, via em PDF),
    # da O.S. e com ou sem pagamento. Ver `views_assinatura_os.py`.
    path(
        'ordens-servico/<int:pk>/assinatura/',
        AssinaturaOSInnerView.as_view(),
        name='assinatura_os_inner',
    ),
    path(
        'ordens-servico/<int:pk>/assinatura/link/',
        LinkAssinaturaOSView.as_view(),
        name='assinatura_os_link',
    ),
    path(
        'ordens-servico/<int:pk>/assinatura/estado/',
        EstadoAssinaturaOSView.as_view(),
        name='assinatura_os_estado',
    ),
    path(
        'ordens-servico/<int:pk>/assinatura/via/',
        ViaAssinaturaOSView.as_view(),
        name='assinatura_os_via',
    ),

    # ---------------- produção ----------------
    path('producao/', MinhaProducaoView.as_view(), name='minha_producao'),
    # A lista de montagem: as máquinas dos pedidos pagos e dos orçamentos
    # aprovados, a fila, as 7 etapas e as regras (LEIA-ME-V10, seção 112).
    path('producao/montagem/', ListaMontagemView.as_view(), name='lista_montagem'),
    # os projetos aprovados no Arquiteto 3D: o 3D, os processos e as pranchas (seção 192)
    path('producao/projetos/', ProjetosProducaoView.as_view(), name='projetos_producao'),
    path('producao/projetos/<int:pk>/', ProjetoProducaoView.as_view(), name='projeto_producao'),
    path('producao/guias/', GuiasProducaoView.as_view(), name='guias_producao'),
    path('producao/produtos/', ProdutosProducaoView.as_view(), name='produtos_producao'),
    path('producao/ordens/', OrdensProducaoView.as_view(), name='ordens_producao'),
    path(
        'producao/ordens/<int:pk>/',
        OrdemProducaoDetalheView.as_view(),
        name='producao_ordem_detalhe',
    ),
    path(
        'producao/ordens/<int:pk>/etapas/<int:etapa_id>/',
        AtualizarEtapaProducaoView.as_view(),
        name='atualizar_etapa_producao',
    ),

    # ---------------- avisos ao vivo ----------------
    # As bolinhas do menu e a central se atualizam sozinhas por aqui: o
    # painel fica aberto o dia inteiro, e aviso que só aparece depois de
    # relogar chega tarde demais.
    path('avisos/estado/', EstadoAvisosView.as_view(), name='avisos_estado'),
    # O aparelho pede (ou desiste de) receber aviso quando o painel está
    # fechado -- é o único caminho até quem está na estrada.
    path('avisos/aparelho/', InscricaoPushView.as_view(), name='avisos_aparelho'),
    # A folha que resolve o aviso ali mesmo (LEIA-ME-V10, seção 116): a
    # lista do que falta e as ações que já existem nas telas. Só leitura.
    path(
        'avisos/resolver/<slug:chave>/',
        ResolverAvisoView.as_view(),
        name='resolver_aviso',
    ),

    # ---------------- notificações do aplicativo (cliente) ----------------
    # Outro público, outra tela: aqui a LOJA fala com quem baixou o
    # aplicativo. Ver `avisos_app.py` para o porquê de as duas listas de
    # aparelhos serem separadas.
    path('aplicativo/avisos/', AvisosDoAplicativoView.as_view(), name='avisos_app'),

    # ---------------- acesso ----------------
    path('login/inner/', LoginInternoView.as_view(), name='login_inner'),
    path('logout/inner/', LogoutInnerView.as_view(), name='logout_inner'),
    path('minha-conta/', MinhaContaView.as_view(), name='minha_conta_inner'),
    path('equipe/', UsuariosEquipeInnerView.as_view(), name='usuarios_equipe'),
    # O que as regras de conta barraram (e-mail repetido, login pausado,
    # login social recusado), para a Gestão revisar. Ver contas/views.py.
    path('seguranca/contas/', SegurancaContasView.as_view(), name='seguranca_contas'),
    path(
        'equipe/avaliacoes/',
        AvaliacaoSetoresInnerView.as_view(),
        name='avaliacao_setores',
    ),

    # ---------------- demais telas ----------------
    path('vendas/inner/', VendasView.as_view(), name='vendas_inner'),
    # As métricas unificadas: site, orçamento e serviços (seção 147).
    path('vendas/metricas/inner/', MetricasDeVendasView.as_view(), name='vendas_metricas_inner'),
    path('pedidos/inner/', PedidosView.as_view(), name='pedidos_inner'),
    # O andamento do pedido do site (pago -> ... -> finalizado); a venda
    # acompanha. Ver `views_funil.py`.
    path(
        'pedidos/<int:pk>/andamento/',
        AndamentoPedidoView.as_view(),
        name='andamento_pedido',
    ),
    # A transportadora e o rastreio do pedido que já saiu (seção 106).
    path(
        'pedidos/<int:pk>/envio/',
        EnvioPedidoView.as_view(),
        name='envio_pedido',
    ),
    path('manutencoes/inner/', ManutencaoInnerView.as_view(), name='manutencao_inner'),
]

# ---------------- recursos humanos (app `rh`) ----------------
# Colaboradores, documentos, ponto, tarefas e o termo de exclusividade.
# Entram na mesma lista (e não por `include`) para a varredura de
# tests_urls.py abrir cada uma pelo nome. Ver rh/urls.py.
from rh.urls import urlpatterns as rotas_do_rh  # noqa: E402

urlpatterns += rotas_do_rh
