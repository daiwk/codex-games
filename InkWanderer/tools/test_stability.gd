extends SceneTree
# godot --headless --path . --fixed-fps 60 -s tools/test_stability.gd
# Optional: -- --frames=18000 --seed=6039186
# Keep both fighters alive for a long duel. All movement and attacks pass
# through the game's input handler, cooldowns, animation and collision code.
const KEYS := [KEY_J,KEY_J,KEY_J,KEY_J,KEY_F,KEY_SPACE,KEY_V,KEY_E,KEY_Q]
const STICK := Vector2(234,620)
var game
var rng := RandomNumberGenerator.new()
var frames := 12000
var tick := 0
var mounted := 0
var swaps := 0
var exposed := 0
var riding := false
var patterns := {}
var stats := {}
var fault := ""

func _initialize():
	rng.seed = 6039186
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--frames="): frames = int(arg.trim_prefix("--frames="))
		if arg.begins_with("--seed="): rng.seed = int(arg.trim_prefix("--seed="))
	call_deferred("start")

func start():
	game = preload("res://main.tscn").instantiate()
	root.add_child(game)
	game.autoplay = false
	game.challenge = true
	game.seed_rng.seed = 1751
	game.seed_rng.randf() # Follow the initial challenge with a new spawn angle.
	game.restart()
	game.audio.stop_all()
	var press := InputEventScreenTouch.new()
	press.index = 0
	press.position = STICK
	press.pressed = true
	game._unhandled_input(press)
	print("Stability test: ",frames," steps, input seed ",rng.seed)

func drive():
	# Sweep the stick through changing diagonals while alternating fast
	# combo requests, evasions, mounted attacks and dismounts.
	var n := tick + 900
	var drag := InputEventScreenDrag.new()
	drag.index = 0
	drag.position = STICK + Vector2.from_angle(sin(n*.049)*TAU+n*.012)*game.hud.pad_size()
	game._unhandled_input(drag)
	if n%13 == 0:
		var key := InputEventKey.new()
		key.keycode = KEYS[rng.randi_range(0,KEYS.size()-1)]
		key.pressed = true
		game._unhandled_input(key)
		key.pressed = false
		game._unhandled_input(key)
	# Exercise both vulnerability and enrage. Only health is replenished.
	game.player.hp = game.player.max_hp
	game.boss.hp = 408. if n%1800<1200 else 320.

func inspect(label: String, sk: Skeleton3D):
	if not stats.has(label):
		stats[label] = {"samples":0,"scale":0.,"pos":0.,"det":0.,"extent":0.}
	var peak: Dictionary = stats[label]
	var bounds := AABB(sk.global_position,Vector3.ZERO)
	# The horse animates translations in every clip. Humanoids animate
	# root translation only, with a small spine offset while mounted.
	var limit := 1. if label=="horse" else .035
	for i in sk.get_bone_count():
		var pose := sk.get_bone_pose(i)
		var rest := sk.get_bone_rest(i)
		var chain := sk.get_bone_global_pose(i)
		var world := sk.global_transform * chain
		var q := sk.get_bone_pose_rotation(i)
		if not (pose.is_finite() and world.is_finite() and q.is_finite()):
			fault = "%s %s nonfinite bone transform" % [label,sk.get_bone_name(i)]
			return
		var scale_error := pose.basis.get_scale().distance_to(rest.basis.get_scale())
		var pos_error := pose.origin.distance_to(rest.origin) if i>0 else 0.
		var det_error := absf(chain.basis.determinant()-1.)
		peak.samples += 1
		peak.scale = maxf(peak.scale,scale_error)
		peak.pos = maxf(peak.pos,pos_error)
		peak.det = maxf(peak.det,det_error)
		bounds = bounds.expand(world.origin)
		if scale_error>.002 or det_error>.01 or pos_error>limit or absf(q.length()-1.)>.001:
			fault = "%s %s scale error %.7f pos error %.7f det error %.7f quaternion length %.7f" % [
				label,sk.get_bone_name(i),scale_error,pos_error,det_error,q.length()]
			return
	peak.extent = maxf(peak.extent,bounds.size.length())
	if peak.extent>5.:
		fault = "%s joint bounds out of range %s" % [label,bounds]

func _physics_process(_dt: float) -> bool:
	if not game: return false
	if tick>0:
		var skin = game.player.skin
		var boss = game.boss
		if boss.state=="free" and boss.exposed>0.: exposed+=1
		if boss.state=="cut": patterns[boss.pattern] = true
		if skin.riding!=riding:
			swaps+=1
			riding = skin.riding
		inspect("hero",skin.sk)
		if fault=="": inspect("boss",boss.skin.sk)
		if riding and fault=="":
			mounted+=1
			inspect("horse",skin.steed._rig)
			var seat: Vector3 = skin.steed.seat
			if not seat.is_finite() or seat.distance_to(skin.joint(0).origin)>.06:
				fault = "Rider disconnected from saddle"
		for actor in game.party:
			if not actor.skin.weapon.global_transform.is_finite() or not actor.skin.tip.is_finite():
				fault = "Nonfinite attachment on actor %d" % actor.id
	if tick>=frames and frames>=3600 and (mounted==0 or swaps<2 or patterns.size()<3 or exposed==0):
		fault = "Insufficient coverage of mounted combat or boss patterns"
	if tick>=frames or fault!="":
		print("Frames ",tick," mounted ",mounted," transitions ",swaps," boss openings ",exposed," patterns ",patterns.keys())
		for label in stats: print(label," ",stats[label])
		if fault!="":
			push_error("Frame %d, hero %s, boss %s/%s: %s" % [
				tick,game.player.state,game.boss.state,game.boss.pattern,fault])
		else: print("PASS stable skeletons")
		quit(int(fault!=""))
		return false
	drive()
	tick+=1
	return false
