extends SceneTree
var game
var tick := 0
var failed := 0
var start: Vector3

func _initialize():
	game = preload("res://main.tscn").instantiate()
	root.add_child.call_deferred(game)

func point(index: int, p: Vector2, down: bool):
	var e := InputEventScreenTouch.new()
	e.index = index
	e.position = p
	e.pressed = down
	root.push_input(e,true)

func button(name: String):
	var p: Vector2 = game.hud.pads()[name][0]
	point(1,p,true)
	point(1,p,false)

func check(ok: bool, message: String):
	print("PASS " if ok else "FAIL ",message)
	if not ok: failed+=1

func _physics_process(_dt):
	tick+=1
	match tick:
		5:
			var center := Vector2(game.hud.size.x*.5,132.)
			point(1,center,true)
			point(1,center,false)
		7:
			check(game.touch and game.boss!=null,"Touch enters duel")
			start = game.player.position
			point(0,Vector2(148,690),true)
			var drag := InputEventScreenDrag.new()
			drag.position = Vector2(282,690)
			drag.index = 0
			root.push_input(drag,true)
			button("mount")
		29:
			check(game.player.skin.riding and game.player.position.x-start.x>1.,"Simultaneous ride and stick movement")
			point(0,Vector2(282,690),false)
			button("lunge")
		48:
			check(game.stick.is_zero_approx() and game.dash_cd>0.,"Stick release and skill")
			button("pause")
		51:
			check(game.paused,"Touch pause")
			point(1,Vector2(500,480),true)
			point(1,Vector2(500,480),false)
		54:
			check(not game.paused,"Touch resume")
			game.restart()
			var click := InputEventMouseButton.new()
			click.position = Vector2(201,320)
			click.button_index = MOUSE_BUTTON_LEFT
			click.pressed = true
			root.push_input(click,true)
			click.pressed = false
			root.push_input(click,true)
		58:
			check(game.mode=="battle" and game.player.state=="cut","Left mouse reaches player through HUD")
			quit(failed)
	return false
