extends Node
# Filma a partida automatica (a vitrine) de um dos jogos kids: espera montar, tira a abertura da frente, mostra o placar e guarda um quadro a cada 3.
# Roda numa COPIA do jogo, como autoload "Filmar" (veja LEIA-ME.md).
var m = null
var fase := 0
var t := 0.0
var n := 0
var quadro := 0
var tema := 0
var modelo := -1
var espera := 5.0
var saida := ""
var total := 200

func _ready() -> void:
	pause_mode = Node.PAUSE_MODE_PROCESS
	saida = OS.get_environment("SAIDA")
	tema = int(OS.get_environment("TEMA"))
	if OS.get_environment("MODELO") != "":
		modelo = int(OS.get_environment("MODELO"))
	if OS.get_environment("TOTAL") != "":
		total = int(OS.get_environment("TOTAL"))
	if OS.get_environment("ESPERA") != "":
		espera = float(OS.get_environment("ESPERA"))
	if OS.get_environment("SEMENTE") != "":
		seed(int(OS.get_environment("SEMENTE")))

func _process(dt: float) -> void:
	if m == null:
		m = get_tree().get_root().get_node_or_null("Main")
		return
	t += dt
	if fase == 0 and m.demo_on and m.state == m.PLAY and not m.building:
		if m.theme_i != tema or (modelo >= 0 and m.model_i != modelo):
			m.theme_i = tema
			m.demo_n = 0
			if modelo >= 0:      # o _demo_start sorteia o veiculo: repete ate dar o pedido
				m.model_i = modelo
			m._demo_start()
		fase = 1
		t = 0.0
	elif fase == 1 and m.state == m.PLAY and m.demo_on and not m.building:
		m.hud.visible = true
		m.att.visible = false
		fase = 2
		t = 0.0
	elif fase == 2:
		m.att.visible = false
		m.hud.visible = true
		m.demo_t = 0.0
		if m.splash.visible:
			if m.splash_tw and m.splash_tw.is_valid():
				m.splash_tw.kill()
			m.splash.visible = false
		if t < espera:
			VisualServer.render_loop_enabled = false
		else:
			quadro += 1
			VisualServer.render_loop_enabled = quadro % 3 == 2      # so desenha o quadro que vai ser guardado
			if quadro % 3 == 0:
				var im: Image = get_viewport().get_texture().get_data()
				im.flip_y()
				im.save_png("%s/q%03d.png" % [saida, n])
				n += 1
				if n >= total:
					get_tree().quit()
	if OS.get_ticks_msec() > 400000:
		print("PAROU na fase ", fase, " estado ", m.state)
		get_tree().quit()
