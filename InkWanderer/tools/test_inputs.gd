extends SceneTree
# Exercise the public input path, including held keys, rather than calling
# fighter methods or editing hit points. Optional screenshots go to --shots=.
var game
var shots := ""
var tick := 0
var failures := 0
var start: Vector3
var stopped: float
var won := false
var died := false
var before_pause := 0.

func _initialize():
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--shots="): shots = arg.trim_prefix("--shots=")
	game = preload("res://main.tscn").instantiate()
	root.add_child.call_deferred(game)

func key(k: Key, down := true):
	var e := InputEventKey.new()
	e.keycode = k
	e.physical_keycode = k
	e.pressed = down
	Input.parse_input_event(e)
	Input.flush_buffered_events()

func tap(k: Key):
	key(k)
	key(k,false)

func check(test: bool, why: String):
	print("PASS " if test else "FAIL ",why)
	if not test: failures+=1

func photo(name: String):
	if shots=="": return
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(shots+"/"+name+".png")

func _physics_process(_delta: float) -> bool:
	tick+=1
	match tick:
		8:
			check(game.mode=="ready","Standoff before first input")
			photo("title")
			start = game.player.position
		10: tap(KEY_B)
		13:
			check(not game.water and game.grove.visible and not game.mountains.visible,"B switches to bamboo")
			photo("bamboo")
		16: tap(KEY_B)
		20:
			check(game.water and game.mountains.visible and not game.grove.visible,"B restores lake")
			key(KEY_D)
		40:
			key(KEY_D,false)
			check(game.player.position.x-start.x>.9,"D moves the traveller right")
			key(KEY_J)
		83: photo("fight")
		130:
			key(KEY_J,false)
			check(game.events[0]>0 and game.events[1]>0 and game.events[2]>0,"Three-stage held combo")
		156: tap(KEY_SPACE)
		174:
			check(game.events[4]>0,"Space dodge")
			photo("evade")
		190: tap(KEY_E)
		216:
			check(game.events[3]>0,"E skill")
			photo("skill")
		240: tap(KEY_P)
		244: before_pause = game.clock
		257:
			check(game.paused and is_equal_approx(game.clock,before_pause),"Pause stops combat")
			tap(KEY_P)
			tap(KEY_H)
		262:
			check(not game.hud.visible,"Hide UI")
			tap(KEY_H)
			tap(KEY_R)
		270:
			check(game.mode=="ready" and game.player.hp==100.,"Restart restores the run")
			key(KEY_J)
		320: key(KEY_J,false)
	if tick>320 and not died and game.mode=="lost":
		check(true,"Defeat by normal incoming attacks")
		photo("lost")
		died = true
		stopped = tick
	if died and not won and tick==int(stopped)+5: tap(KEY_SPACE)
	if died and not won and tick==int(stopped)+15: key(KEY_J)
	if died and not won and tick>stopped+15 and tick%378==0: tap(KEY_E)
	if died and not won and game.mode=="reward":
		won = true
		key(KEY_J,false)
		photo("reward")
		print("Reward at ",tick)
		stopped = tick
	if won and tick==int(stopped)+6: tap(KEY_2)
	if won and tick==int(stopped)+18:
		check(game.round_id==2 and game.buffs.reduce(func(acc,v):return acc+v,0)==1,"Boon starts next encounter")
		check(game.min_gap>1.05,"Combat separation")
		game.paused = true
		game.audio.stop_all()
	if (won and tick>stopped+124) or tick==5400:
		check(died and won,"Victory and defeat reachable")
		quit(failures)
	return false
