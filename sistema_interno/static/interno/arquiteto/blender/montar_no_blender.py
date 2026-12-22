# -*- coding: utf-8 -*-
"""Lazer & Sport, Arquiteto 3D: monta o projeto no Blender, tira as fotos realistas e faz o filme.

Como usar (Blender 4.2 ou mais novo; https://www.blender.org/download/):
  * Windows: dois cliques em "Abrir no Blender.bat".
  * Qualquer sistema:  blender --python montar_no_blender.py
  * Sem abrir a tela:  blender -b --python montar_no_blender.py -- --fotos --filme
  * Sem o Blender instalado, só com Python:  pip install bpy ; python montar_no_blender.py --fotos

Opções: --fotos  --filme  --largura 1920  --amostras 160  --camera "quem chega"  --pasta CAMINHO
Tudo sai na pasta "pronto", ao lado deste arquivo: o projeto.blend, as fotos e o filme.
"""
import argparse
import json
import math
import os
import re
import sys
import unicodedata

import bpy
from mathutils import Vector

AQUI = os.path.dirname(os.path.abspath(__file__))


def opcoes():
    fora = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ([] if bpy.app.binary_path else sys.argv[1:])
    p = argparse.ArgumentParser(add_help=False)
    p.add_argument("--fotos", action="store_true")
    p.add_argument("--filme", action="store_true")
    p.add_argument("--largura", type=int, default=1920)
    p.add_argument("--amostras", type=int, default=160)
    p.add_argument("--camera", default="")
    p.add_argument("--pasta", default=AQUI)
    p.add_argument("--quadros", type=int, default=0, help="só os primeiros N quadros do filme (para testar)")
    return p.parse_known_args(fora)[0]


def no_blender(p):
    """De metros com y para cima (a tela) para z para cima (o Blender)."""
    return Vector((p[0], -p[2], p[1]))


def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30  # antes de trazer: o movimento das peças é lido em segundos e guardado em quadros


def trazer(pasta):
    bpy.ops.import_scene.gltf(filepath=os.path.join(pasta, "projeto.glb"))


def entrada(no, *nomes):
    for n in nomes:
        if n in no.inputs:
            return no.inputs[n]
    return None


def ver_atraves(mat):
    """A parede e o teto só existem de dentro: olhando de fora, vê-se o projeto por eles (como na tela)."""
    nos, liga = mat.node_tree.nodes, mat.node_tree.links
    saida = next((n for n in nos if n.type == "OUTPUT_MATERIAL"), None)
    if not saida or not saida.inputs["Surface"].is_linked:
        return
    cor = saida.inputs["Surface"].links[0].from_socket
    geo, vazio, mistura = nos.new("ShaderNodeNewGeometry"), nos.new("ShaderNodeBsdfTransparent"), nos.new("ShaderNodeMixShader")
    liga.new(geo.outputs["Backfacing"], mistura.inputs[0])
    liga.new(cor, mistura.inputs[1])
    liga.new(vazio.outputs[0], mistura.inputs[2])
    liga.new(mistura.outputs[0], saida.inputs["Surface"])


def e_da_sala(o):
    """A parede, o teto e as luminárias (as repetidas chegam como filhas de um nó com o nome)."""
    while o:
        if re.match(r"(parede|teto|luminarias)", o.name):
            return True
        o = o.parent
    return False


def acabamento():
    """O que o .glb não leva: o brilho da fibra e do plástico, e a sala que se vê por dentro."""
    da_sala = set()
    for o in bpy.data.objects:
        if o.type == "MESH" and e_da_sala(o):
            o.visible_shadow = False
            for v in o.material_slots:
                if v.material:
                    da_sala.add(v.material.name)
    for mat in bpy.data.materials:
        if not mat.node_tree:
            continue
        for no in mat.node_tree.nodes:
            if no.type != "BSDF_PRINCIPLED":
                continue
            aspero, capa = entrada(no, "Roughness"), entrada(no, "Coat Weight", "Clearcoat")
            if aspero and not aspero.is_linked and aspero.default_value < 0.45 and capa:
                capa.default_value = max(capa.default_value, 0.35)
        if mat.name in da_sala:
            ver_atraves(mat)


def luzes(sala):
    mundo = bpy.data.worlds.new("Céu claro")
    bpy.context.scene.world = mundo
    if not mundo.node_tree:
        mundo.use_nodes = True
    fundo = next(n for n in mundo.node_tree.nodes if n.type == "BACKGROUND")
    fundo.inputs[0].default_value, fundo.inputs[1].default_value = (0.9, 0.94, 1.0, 1.0), 0.32
    # quem olha de fora vê um fundo de estúdio; a luz que entra na sala é a do céu
    nos, liga = mundo.node_tree.nodes, mundo.node_tree.links
    estudio, raio, mistura = nos.new("ShaderNodeBackground"), nos.new("ShaderNodeLightPath"), nos.new("ShaderNodeMixShader")
    estudio.inputs[0].default_value, estudio.inputs[1].default_value = (0.9, 0.92, 0.95, 1.0), 1.0
    saida = next(n for n in nos if n.type == "OUTPUT_WORLD")
    liga.new(raio.outputs["Is Camera Ray"], mistura.inputs[0])
    liga.new(fundo.outputs[0], mistura.inputs[1])
    liga.new(estudio.outputs[0], mistura.inputs[2])
    liga.new(mistura.outputs[0], saida.inputs[0])
    xs, zs = [p[0] for p in sala["contorno"]], [p[1] for p in sala["contorno"]]
    larg, fundo_m, pe = max(xs) - min(xs), max(zs) - min(zs), sala["pe"]
    nx, nz = max(1, round(larg / 4)), max(1, round(fundo_m / 4))
    lugar = bpy.data.collections.new("Luzes")
    bpy.context.scene.collection.children.link(lugar)
    for i in range(nx):
        for k in range(nz):
            dado = bpy.data.lights.new("Luminária", "AREA")
            dado.shape, dado.size, dado.size_y = "RECTANGLE", 1.6, 0.8
            dado.energy, dado.color = 9 * pe * (larg / nx) * (fundo_m / nz) / 16, (1.0, 0.95, 0.87)
            o = bpy.data.objects.new("Luminária", dado)
            o.location = no_blender((min(xs) + (i + 0.5) * larg / nx, pe - 0.08, min(zs) + (k + 0.5) * fundo_m / nz))
            o.visible_camera = False
            lugar.objects.link(o)
    sol = bpy.data.lights.new("Luz de cima", "SUN")
    sol.energy, sol.angle, sol.color = 0.9, math.radians(9), (1.0, 0.96, 0.9)
    o = bpy.data.objects.new("Luz de cima", sol)
    o.rotation_euler = (math.radians(32), math.radians(18), math.radians(24))
    lugar.objects.link(o)


def apontar(obj, de, para):
    obj.location = de
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = (para - de).to_track_quat("-Z", "Y")


def cameras(cenas):
    lugar = bpy.data.collections.new("Câmeras")
    bpy.context.scene.collection.children.link(lugar)
    prontas = []
    for c in cenas["cameras"]:
        dado = bpy.data.cameras.new(c["nome"])
        dado.sensor_fit, dado.angle_y, dado.clip_start = "VERTICAL", math.radians(c["abertura"]), 0.05
        o = bpy.data.objects.new("Câmera: " + c["nome"], dado)  # o objeto fotografado tem o mesmo nome
        o["foto"] = c["nome"]
        apontar(o, no_blender(c["de"]), no_blender(c["para"]))
        lugar.objects.link(o)
        prontas.append(o)
    quadros = cenas["passeio"]["quadros"]
    filme = None
    if quadros:
        dado = bpy.data.cameras.new("Passeio")
        dado.sensor_fit, dado.angle_y, dado.clip_start = "VERTICAL", math.radians(62), 0.05
        filme = bpy.data.objects.new("Passeio", dado)
        lugar.objects.link(filme)
        antes = None
        for i, q in enumerate(quadros):
            f = 1 + i * cenas["passeio"]["passo"]
            apontar(filme, no_blender(q[:3]), no_blender(q[3:]))
            if antes and antes.dot(filme.rotation_quaternion) < 0:
                filme.rotation_quaternion.negate()  # o mesmo olhar, sem dar a volta inteira entre dois quadros
            antes = filme.rotation_quaternion.copy()
            filme.keyframe_insert("location", frame=f)
            filme.keyframe_insert("rotation_quaternion", frame=f)
        bpy.context.scene.frame_end = 1 + (len(quadros) - 1) * cenas["passeio"]["passo"]
    return prontas, filme


def ajustes(op):
    cena = bpy.context.scene
    cena.render.engine = "CYCLES"
    cena.cycles.samples, cena.cycles.use_adaptive_sampling, cena.cycles.adaptive_threshold = op.amostras, True, 0.03
    cena.cycles.use_denoising = True
    cena.cycles.max_bounces, cena.cycles.transparent_max_bounces = 8, 24
    cena.render.resolution_x, cena.render.resolution_y = op.largura, round(op.largura * 9 / 16)
    cena.render.film_transparent = False
    # as cores do projeto têm de sair como na tela: o AgX lava as cores vivas, o neutro não
    for vista in ("Khronos PBR Neutral", "AgX", "Standard"):
        try:
            cena.view_settings.view_transform = vista
            break
        except TypeError:
            continue
    cena.view_settings.exposure = 0.0
    # a placa de vídeo, se houver (OptiX, CUDA, HIP, Metal ou oneAPI); senão, o processador
    try:
        pref = bpy.context.preferences.addons["cycles"].preferences
        for tipo in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
            try:
                pref.compute_device_type = tipo
            except TypeError:
                continue
            pref.get_devices()
            placas = [d for d in pref.devices if d.type == tipo]
            if placas:
                for d in pref.devices:
                    d.use = d.type == tipo
                cena.cycles.device = "GPU"
                print("Placa de vídeo:", ", ".join(d.name for d in placas))
                break
    except (KeyError, AttributeError):
        pass


def nome_de_arquivo(t):
    # sem acento: o nome passa pelo Windows, pelo Blender e pela tela, e nem todos leem "ã" igual
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode()
    return re.sub(r"[^\w-]+", "-", t).strip("-").lower() or "foto"


def fotografar(op, prontas, saida):
    cena = bpy.context.scene
    cena.render.image_settings.file_format = "JPEG"
    cena.render.image_settings.quality = 94
    feitas = []
    for i, c in enumerate(prontas, 1):
        if op.camera and op.camera.lower() != c["foto"].lower():
            continue
        cena.camera = c
        cena.render.filepath = os.path.join(saida, f"foto-{i:02d}-{nome_de_arquivo(c["foto"])}.jpg")
        print(f"Foto {i} de {len(prontas)}: {c['foto']}")
        bpy.ops.render.render(write_still=True)
        feitas.append(cena.render.filepath)
        print("Pronta:", cena.render.filepath)
    return feitas


def filmar(op, camera, saida):
    cena = bpy.context.scene
    cena.camera = camera
    if op.quadros:
        cena.frame_end = min(cena.frame_end, op.quadros)
    imagem = cena.render.image_settings
    if hasattr(imagem, "media_type"):
        imagem.media_type = "VIDEO"
    imagem.file_format = "FFMPEG"
    cena.render.ffmpeg.format, cena.render.ffmpeg.codec, cena.render.ffmpeg.constant_rate_factor = "MPEG4", "H264", "HIGH"
    cena.render.filepath = os.path.join(saida, "passeio.mp4")
    cena.cycles.samples = min(op.amostras, 64)
    print(f"Filmando {cena.frame_end} quadros")
    bpy.app.handlers.render_post.append(lambda c, *_: print("Quadro", c.frame_current))
    bpy.ops.render.render(animation=True)
    return cena.render.filepath


def principal():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)  # quem chamou acompanha linha a linha
    op = opcoes()
    with open(os.path.join(op.pasta, "cenas.json"), encoding="utf-8") as arq:
        cenas = json.load(arq)
    saida = os.path.join(op.pasta, "pronto")
    os.makedirs(saida, exist_ok=True)
    limpar()
    trazer(op.pasta)
    acabamento()
    luzes(cenas["sala"])
    prontas, filme = cameras(cenas)
    ajustes(op)
    bpy.context.scene.camera = next((c for c in prontas if c["foto"] == "quem chega"), prontas[0])
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(saida, "projeto.blend"), compress=True)
    print("Projeto montado:", cenas["nome"], "|", len(prontas), "câmeras |", len(cenas["passeio"]["quadros"]), "pontos do passeio")
    if op.fotos:
        fotografar(op, prontas, saida)
    if op.filme and filme:
        print("Filme:", filmar(op, filme, saida))


principal()
