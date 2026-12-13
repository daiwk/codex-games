extends SceneTree
var game
var frame := 0
var shots := ""
var seen := {}
var errors := 0
var widest := 0.
var apex := 0.
var hooves := 0
var seat_gap := 0.
var last_tell := Vector3.ZERO
var telegraph_error := 0.
var fury := false
var hit_p: int
var minimum := 99.
var win := -1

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
	if not test: errors+=1

func photo(name: String):
	if not shots: return
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(shots+"/"+name+".png")

func _physics_process(_dt):
	frame+=1
	if frame==5: photo("menu")
	if frame==8: tap(KEY_T)
	if frame==10:
		check(game.party.size()==2 and game.boss!=null and game.mode=="ready","T switches to the duel")
		tap(KEY_Q)
	if frame==34: check(game.dash_cd>0.,"Q consumes a charge")
	if frame==55: tap(KEY_F)
	if frame==71: check(game.leap_cd>0.,"F takes off")
	if frame==131: tap(KEY_V)
	if frame==153:
		check(game.player.skin.riding,"Mount")
		key(KEY_D)
	if frame==178:
		key(KEY_D,false)
		tap(KEY_Q)
	if frame==212: tap(KEY_E)
	if frame==273: tap(KEY_V)
	if frame==306:
		check(not game.player.skin.riding,"Dismount")
		key(KEY_J)
	if frame==390: tap(KEY_V)
	if game.boss:
		var a=game.player
		var b=game.boss
		if a.skin.riding:
			hooves+=a.skin.steed.contacts.size()
			seat_gap=maxf(seat_gap,a.skin.steed.seat.distance_to(a.skin.joint(0).origin))
		if b.tell>=0.:
			if not seen.has(b.pattern): photo(b.pattern)
			seen[b.pattern]=true
			telegraph_error=maxf(telegraph_error,b.source.distance_to(b.position))
		if b.furious: fury=true
		apex=maxf(apex,a.skin.altitude)
		if a.state=="cut" and a.index==5 and not a.skin.riding:
			widest=maxf(widest,a.skin.joint(3).origin.distance_to(a.skin.joint(8).origin))
		if a.hp>0. and b.hp>0.: minimum=minf(minimum,a.position.distance_to(b.position))
		if frame in [30,43,73,93,155,169,190,223,289,400,495]: photo("pose"+str(frame))
		if frame>410 and game.mode=="battle":
			if b.tell>.74 and game.skill_cd<=0.: tap(KEY_E)
			elif game.dash_cd<=0. and frame%22==0: tap(KEY_Q)
			elif game.leap_cd<=0. and frame%29==0: tap(KEY_F)
			elif frame%111==0: tap(KEY_SPACE)
		if win==-1 and game.mode=="reward":
			key(KEY_J,false)
			win=frame
			photo("duelwin")
	if win>0 and frame==win+6: tap(KEY_1)
	if (win>0 and frame>=win+20) or game.mode=="lost" or frame>=2000:
		print("frame ",frame," patterns ",seen," stance ",widest," apex ",apex," hooves ",hooves," hip-to-seat ",seat_gap," gap ",minimum," HP ",game.player.hp)
		check(widest>1.05 and apex>.87,"Bow stance and flying trajectory")
		check(hooves>3 and seat_gap<.6,"Hoof events and seat alignment")
		check(telegraph_error<.001 and seen.size()==3,"All three locked warnings")
		check(fury and win>0 and game.round_id==3 and game.party.size()==4,"Fury, victory, next encounter")
		game.audio.stop_all()
		quit(errors)
	return false
