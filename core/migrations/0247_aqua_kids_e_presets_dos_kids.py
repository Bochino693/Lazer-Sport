# O quarto lançamento da linha Kids no Gerador e os presets dos quatro
# (LEIA-ME-V10, seção 177).
#
# 1) AQUA KIDS (jet ski), repositório Bochino693/lancha-beta, entra semeado
#    como entraram os outros três na 0246: aparece no Gerador assim que o site
#    sobe, mesmo que a procura no GitHub falhe na primeira vez.
#
# 2) OS PRESETS. Quando a 0246 foi escrita os Kids chegavam SEM
#    export_presets.cfg e o Gerador criava o preset. Em 16/12/2026 os quatro
#    repositórios passaram a trazer os deles -- "Android (TV Box Mali-450)" e
#    "Windows Desktop" --, com o ícone e o nome de pacote do Android que o jogo
#    escolheu (br.com.lazersport.<jogo>). O nome de pacote não pode mudar de
#    uma montagem para a outra (a TV Box trataria como outro aplicativo), então
#    o Gerador tem que usar o preset DO JOGO. A procura no GitHub grava isso
#    sozinha na primeira olhada; aqui fica garantido também para o caso de ela
#    ainda não ter conseguido olhar.
#
# Só DADOS (regra da casa: nunca esquema e RunPython no mesmo arquivo). Não
# mexe em linha que a procura já conferiu (pushed_at preenchido) nem em linha
# que alguém já tenha com outros presets.

from django.db import migrations

PRESETS_DOS_KIDS = [
    {"nome": "Android (TV Box Mali-450)", "plataforma": "android"},
    {"nome": "Windows Desktop", "plataforma": "windows"},
]

AQUA_KIDS = {
    "repo": "Bochino693/lancha-beta", "slug": "aqua-kids", "titulo": "Aqua Kids", "nome_projeto": "Aqua Kids",
    "motor": "3.6", "renderizador": "gles2",
}

JA_SEMEADOS = ("Bochino693/air-beta", "Bochino693/moto-beta", "Bochino693/car-beta")


def _semear(apps, schema_editor):
    Jogo = apps.get_model("core", "JogoDescoberto")
    ja_tem = Jogo.objects.filter(repo__iexact=AQUA_KIDS["repo"]).exists() \
        or Jogo.objects.filter(slug=AQUA_KIDS["slug"]).exists()
    if not ja_tem:
        # pushed_at vazio: a primeira procura olha o repositório e confirma (ou corrige) estes dados
        Jogo.objects.create(ref="main", e_jogo=True, pasta="", pushed_at="",
                            presets=[dict(p) for p in PRESETS_DOS_KIDS], **AQUA_KIDS)
    for repo in JA_SEMEADOS:
        for jogo in Jogo.objects.filter(repo__iexact=repo, pushed_at=""):
            if not jogo.presets:
                jogo.presets = [dict(p) for p in PRESETS_DOS_KIDS]
                jogo.save(update_fields=["presets"])


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0246_semear_jogos_descobertos"),
    ]

    operations = [
        migrations.RunPython(_semear, migrations.RunPython.noop),
    ]
