extends SceneTree

# Sample the same simulation as the recording before each physics step.
# Keep this separate from the shipping input and animation controllers.
var game
var frames := 0
var inward := 0
var peak_grip := 0.
var grip_cut := 0.
var tip_delta := 0.
var peak_hand := 0.
var min_toe := 1.
var peak_altitude := .0
var drift: Array[float] = []
var foot := Vector3.ZERO
var edge_turn := 0.
var edge := Vector3.ZERO
var previous := Vector3.ZERO
var last_hand := Vector3.ZERO
var trail_error := .0
var failure := false

func _initialize():
	if not "--demo" in OS.get_cmdline_user_args():
		push_error("Supply -- --demo")
		quit(1)
	game = preload("res://main.tscn").instantiate()
	root.add_child.call_deferred(game)

func _physics_process(_dt):
	if not game.player: return false
	frames += 1
	var a = game.player
	var s = a.skin
	var visual: Vector3 = s.weapon.global_basis.x
	var axis: Vector3 = s.weapon.global_basis.y
	var radial: Vector3 = s.hand-s.joint(s.CHEST).origin
	if visual.dot(radial)<-.00001: inward += 1
	if frames>1:
		tip_delta = maxf(tip_delta,previous.distance_to(s.tip))
		peak_hand = maxf(peak_hand,last_hand.distance_to(s.hand))
		edge_turn = maxf(edge_turn,rad_to_deg(edge.angle_to(visual)))
	previous = s.tip
	last_hand = s.hand
	edge = visual
	var error: float = (s.joint(17)*s.LEFT_PALM-s.hand).cross(axis).length()
	peak_grip = maxf(peak_grip,error)
	if a.live_edge():
		grip_cut = maxf(grip_cut,error)
		if s.trail.samples.size():
			var expect: Vector3 = s.hand.lerp(s.tip,1.13 if a.index==3 else 1.055)
			trail_error = maxf(trail_error,expect.distance_to(s.trail.samples[-1]))
	var ankle: Vector3 = s.joint(3).origin
	if s.anchored[0] and a.state=="free" and a.velocity.length()>1.3 and a.timer>.13 and ankle.y<.146:
		drift.append(foot.distance_to(ankle))
	foot = ankle
	peak_altitude = maxf(peak_altitude,s.altitude)
	for person in game.party:
		if person.hp>0.:
			min_toe = minf(min_toe,minf(person.skin.joint(4).origin.y,person.skin.joint(9).origin.y))
	if frames==900:
		drift.sort()
		print("Frames ",frames," inward ",inward," largest edge turn (deg) ",edge_turn)
		print("Peak hand / tip delta (m) ",peak_hand," / ",tip_delta)
		print("Max secondary grip offset (m) all / active ",peak_grip," / ",grip_cut)
		print("Max active ribbon endpoint error (m) ",trail_error)
		print("Toe min / apex / separation (m) ",min_toe," / ",peak_altitude," / ",game.min_gap)
		if drift.size(): print("Left stance samples ",drift.size()," median travel (m) ",drift[drift.size()/2])
		print("Actions, hits, received ",game.events," tone mask ",game.ink_mask," phase ",game.mode)
		var victory: bool = game.boss.hp<=0. if game.boss else game.mode=="reward"
		failure = inward>0 or tip_delta>.98 or grip_cut>.055 or min_toe<-.01 or game.ink_mask!=31 or game.min_gap<1.03 or not victory or trail_error>.0005
		quit(1 if failure else 0)
	return false
