extends SceneTree
## A portrait camera for recording. --demo uses the shipping input performance
## and controller. Only the scenery breakdown and horse study are staged.
var game
var take := ""
var t := 0.
var focus := Vector3.ZERO
var distance := 0.

func _initialize():
	call_deferred("prepare")

func prepare():
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--take="): take = arg.trim_prefix("--take=")
	game = preload("res://main.tscn").instantiate()
	root.add_child(game)
	if game.audio.score: game.audio.score.stop()
	game.camera.fov = 44.
	if take in ["layers","ride","end"]:
		for a in game.party:
			if a!=game.player: a.visible = false
		if take=="ride":
			game.set_physics_process(false)
			game.player.saddle(true)
			game.player.position = Vector3(0,0,4.45)
			game.player.rotation.y = PI*.5
		else:
			game.player.position = Vector3.ZERO
			game.player.rotation.y = -2.22 if take=="end" else 1.05

func ride(dt: float):
	var rider = game.player
	var step := 1.23 * maxf(t-.28,0.)
	var direction := Vector3(cos(step),0,-sin(step))
	rider.walk(direction*(5.47 if t>.28 else 0.),direction,dt)
	rider.advance(dt)
	rider.animate(dt,3)
	game.resolve(rider)
	game.ripples.advance(dt)
	game.splashes.advance(dt)
	game.lake.set_shader_parameter("clock",t)

func frame_at(at: Vector3, pitch: float, yaw: float, radius: float):
	var offset := Vector3(0,sin(pitch),cos(pitch)).rotated(Vector3.UP,yaw)
	game.camera.position = at+offset*radius
	game.camera.look_at(at)

func _process(dt: float) -> bool:
	if not game: return false
	t += dt
	var hero = game.player
	game.hud.visible = take in ["lake","boss"] and game.mode!="ready"
	if game.hud.visible and game.mode=="reward":
		game.paper.set_shader_parameter("veil",.63)
	if take=="layers":
		for i in 8:
			var layer := i>>1
			var start := layer*.77 + (1.3 if i%2 else 0.)
			var alpha := smoothstep(start,start+1.2,t)
			game.mountains.washes[i].set_shader_parameter("tint",alpha*game.mountains.STRENGTH[layer])
		game.floor_mesh.visible = t>3.58
		game.mountains.get_child(8).visible = t>2.
		hero.visible = t>5.08
		var u := smoothstep(0.,9.,t)
		frame_at(Vector3(0,1.48-.38*u,0),.155+.12*u,-.59+.91*u,22.-13.2*u)
	elif take=="end":
		var u := smoothstep(0.,6.,t)
		frame_at(Vector3(0,1.37+.17*u,0),.097+.079*u,-.045+.52*u,5.7+6.6*u)
	elif take=="ride":
		ride(dt)
		frame_at(hero.position+Vector3.UP*1.43,.177+.19*sin(.64*t)*sin(.64*t),-.31+.52*sin(t*.75),11.4+2.4*cos(t*1.4))
	else:
		var close := take in ["grove","opening"]
		var target: Vector3 = game.center
		var span := 0.
		if close:
			target = hero.position.lerp(game.center,.64)+Vector3.UP*.15
		else:
			# Keep both sides of the duel in the narrower phone frame.
			var other = game.nearest()
			if other: target = target.lerp((hero.position+other.position)*.5+Vector3.UP*1.1,.48)
			else: target = hero.position+Vector3.UP*1.06
			span = hero.position.distance_to(target)
		var radius: float = clampf(game.range_m*.91+maxf(span-1.9,0.)*3.,12.3,21.)
		var angle: float = game.yaw
		var pitch := .295+.052*sin(.73*t)
		if close:
			radius = (10.5 if take=="opening" else 9.9)+.97*cos(t*1.7)
			pitch = .18+.07*sin(.8*t) if game.water else .46+.092*sin(t*.79)
			angle = -.54+.89*sin(t*.68)
		var k := 1. if distance==0. else 1.-exp(-dt*(11. if close else 8.))
		distance = lerpf(distance,radius,k*.9)
		focus = focus.lerp(target,k)
		var jitter: Vector3 = Vector3(sin(t*103.),cos(t*92.),0.)*.065*game.shake*game.shake
		frame_at(focus+jitter,pitch,angle,distance-game.dolly*.67)
	if (take in ["grove","opening"] and t>9.7) or game.mode=="reward":
		game.audio.stop_all()
	return false
