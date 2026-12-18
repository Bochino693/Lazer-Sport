# core/api/urls.py

from django.urls import path

from .auth_app_views import AppEntrarSocial, AppTokenSocial
from .gerador_views import (
    GeradorApkRegistrarAPI,
    GeradorAppAPI,
    GeradorChaveAPI,
    GeradorCommitsAPI,
    GeradorEuAPI,
    GeradorFonteAPI,
    GeradorJogosAPI,
    GeradorLicencaBuscarAPI,
    GeradorLicencaCriarAPI,
    GeradorMotorAPI,
)
from .licenca_views import LicencaPulsoAPI, LicencaValidarAPI
from .auth_views import LoginAPI, LogoutAPI, PerfilAPI, RegistroAPI
from .carrinho_views import SincronizarCarrinhoAPI
from .favoritos_views import FavoritoAlternarAPI, FavoritoListaAPI
from .pontos_views import (
    LojaCuponsAPI,
    MeusCuponsAPI,
    PontosResumoAPI,
    ResgatarCupomAPI,
)
from .views import (
    BrinquedoDetalheAPI,
    BrinquedoListAPI,
    CategoriaListAPI,
    ComboListAPI,
    EstabelecimentoListAPI,
    EventoListAPI,
    ManutencaoListCreateAPI,
    PecaDetalheAPI,
    PecaListAPI,
    PedidoListAPI,
    PromocaoListAPI,
    StatusAPI,
)

app_name = "api"

urlpatterns = [
    # ---------- Saúde da API ----------
    path("status/", StatusAPI.as_view(), name="status"),

    # ---------- Autenticação ----------
    path("auth/login/", LoginAPI.as_view(), name="login"),
    path("auth/registro/", RegistroAPI.as_view(), name="registro"),
    path("auth/logout/", LogoutAPI.as_view(), name="logout"),
    path("auth/perfil/", PerfilAPI.as_view(), name="perfil"),

    # ---------- Login social do app ----------
    path("auth/app/entrar/", AppEntrarSocial.as_view(), name="app_entrar"),
    path("auth/app/token/", AppTokenSocial.as_view(), name="app_token"),

    # ---------- Catálogo (público) ----------
    path("categorias/", CategoriaListAPI.as_view(), name="categorias"),
    path("brinquedos/", BrinquedoListAPI.as_view(), name="brinquedos"),
    path("brinquedos/<int:pk>/", BrinquedoDetalheAPI.as_view(), name="brinquedo_detalhe"),
    path("pecas/", PecaListAPI.as_view(), name="pecas"),
    path("pecas/<int:pk>/", PecaDetalheAPI.as_view(), name="peca_detalhe"),

    # ---------- Curtidas e lista de desejos (funciona sem login) ----------
    path("favoritos/", FavoritoListaAPI.as_view(), name="favoritos"),
    path(
        "favoritos/alternar/",
        FavoritoAlternarAPI.as_view(),
        name="favoritos_alternar",
    ),

    # ---------- Pontos e loja de cupons (só o aplicativo tem) ----------
    path("pontos/", PontosResumoAPI.as_view(), name="pontos"),
    path("cupons/loja/", LojaCuponsAPI.as_view(), name="cupons_loja"),
    path("cupons/meus/", MeusCuponsAPI.as_view(), name="cupons_meus"),
    path(
        "cupons/resgatar/",
        ResgatarCupomAPI.as_view(),
        name="cupons_resgatar",
    ),

    # ---------- Licença das máquinas de arcade (seção 167) ----------
    path("licenca/validar/", LicencaValidarAPI.as_view(), name="licenca_validar"),
    path("licenca/pulso/", LicencaPulsoAPI.as_view(), name="licenca_pulso"),

    # ---------- Gerador de APK (programa de Windows; core/gerador_apk.py) ----------
    path("gerador/eu/", GeradorEuAPI.as_view(), name="gerador_eu"),
    path("gerador/jogos/", GeradorJogosAPI.as_view(), name="gerador_jogos"),
    path("gerador/app/", GeradorAppAPI.as_view(), name="gerador_app"),
    path("gerador/motor/", GeradorMotorAPI.as_view(), name="gerador_motor"),
    path("gerador/licencas/", GeradorLicencaCriarAPI.as_view(), name="gerador_licencas"),
    path("gerador/licencas/buscar/", GeradorLicencaBuscarAPI.as_view(), name="gerador_licencas_buscar"),
    path("gerador/fonte/", GeradorFonteAPI.as_view(), name="gerador_fonte"),
    path("gerador/commits/", GeradorCommitsAPI.as_view(), name="gerador_commits"),
    path("gerador/chave/", GeradorChaveAPI.as_view(), name="gerador_chave"),
    path("gerador/apks/", GeradorApkRegistrarAPI.as_view(), name="gerador_apks"),

    # ---------- Institucional (público) ----------
    path("estabelecimentos/", EstabelecimentoListAPI.as_view(), name="estabelecimentos"),
    path("eventos/", EventoListAPI.as_view(), name="eventos"),
    path("combos/", ComboListAPI.as_view(), name="combos"),
    path("promocoes/", PromocaoListAPI.as_view(), name="promocoes"),

    # ---------- Área logada ----------
    path("manutencoes/", ManutencaoListCreateAPI.as_view(), name="manutencoes"),
    path("pedidos/", PedidoListAPI.as_view(), name="pedidos"),
    path(
        "carrinho/sincronizar/",
        SincronizarCarrinhoAPI.as_view(),
        name="carrinho_sincronizar",
    ),
]