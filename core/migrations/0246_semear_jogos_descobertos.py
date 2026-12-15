# Os quatro primeiros jogos que entram sozinhos no Gerador (LEIA-ME-V10, seção 174).
#
# Daqui para frente quem cadastra jogo novo é a procura no GitHub
# (core/gerador_descoberta.py). Estes quatro já vão semeados para aparecerem
# no Gerador assim que o site subir, mesmo que o GitHub esteja fora do ar na
# primeira procura: o Galáxia X (Godot 4.6, só Windows -- o renderizador dele
# é o de computador) e os três lançamentos em Godot 3.6, que chegam sem
# preset (o Gerador cria o preset e coloca a trava ao montar).
#
# Os nomes são os que estavam no project.godot de cada repositório em
# 15/12/2026 (air-beta = Sky Kids, moto-beta = Moto Jet Kids, car-beta =
# Speed Kids). O NOME acompanha o projeto sozinho se mudar de novo; o SLUG,
# que vai na licença das máquinas, fica o daqui.
#
# Só DADOS (a tabela nasce na 0245): a regra da casa é nunca misturar
# esquema e RunPython no mesmo arquivo. Não mexe em linha que já exista.

from django.db import migrations

JOGOS = [
    {
        "repo": "Bochino693/beta900", "slug": "galaxia-x", "titulo": "Galáxia X", "nome_projeto": "Galáxia X",
        "motor": "4.6.1", "renderizador": "forward_plus",
        "presets": [{"nome": "Windows", "plataforma": "windows"}],
    },
    {
        "repo": "Bochino693/air-beta", "slug": "sky-kids", "titulo": "Sky Kids", "nome_projeto": "Sky Kids",
        "motor": "3.6", "renderizador": "gles2", "presets": [],
    },
    {
        "repo": "Bochino693/moto-beta", "slug": "moto-jet-kids", "titulo": "Moto Jet Kids",
        "nome_projeto": "Moto Jet Kids", "motor": "3.6", "renderizador": "gles2", "presets": [],
    },
    {
        "repo": "Bochino693/car-beta", "slug": "speed-kids", "titulo": "Speed Kids", "nome_projeto": "Speed Kids",
        "motor": "3.6", "renderizador": "gles2", "presets": [],
    },
]


def _semear(apps, schema_editor):
    Jogo = apps.get_model("core", "JogoDescoberto")
    for dados in JOGOS:
        if Jogo.objects.filter(repo__iexact=dados["repo"]).exists() or Jogo.objects.filter(slug=dados["slug"]).exists():
            continue
        # pushed_at vazio: a primeira procura olha o repositório e confirma (ou corrige) estes dados
        Jogo.objects.create(ref="main", e_jogo=True, pasta="", pushed_at="", **dados)


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0245_jogo_descoberto"),
    ]

    operations = [
        migrations.RunPython(_semear, migrations.RunPython.noop),
    ]
