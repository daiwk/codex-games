extends Node3D
const Costume = preload("res://scripts/costume.gd")
const CUTS = ["RPGSlash","RPGSpin","RPGChop","RPGSpin","Attack1","Attack1","RPGChop"]
const NAMES = ["a","b","c","skill","enemy","lunge","flight"]
const DURATIONS = [.414,.513,.579,.80,1.02,.61,.82]
const SWING = [Vector2(.24,.64),Vector2(.095,.995),Vector2(.32,.71),Vector2(.012,.999),Vector2(.43,.63),Vector2(.26,.59),Vector2(.28,.72)]
var skin := Costume.new()
var id: int
var state := "free"
var timer := 0.
var duration := 0.
var hp := 100.
var max_hp := 100.
var index := 0
var dir := Vector3.FORWARD
var velocity := Vector3.ZERO
var travel := 0.
var thrust := Vector3.ZERO
var struck := []
var wait := 0.
var immunity := 0.
var flash := 0.
var warning := 0.
var show_bar := 0.
var footstep := 0.
var played := false
var drawn := false
var previous_tip := Vector3.ZERO
var previous_hand := Vector3.ZERO
var last_pos := Vector3.ZERO
var step_length := 0.
var landing := 0.
var flying := false

func saddle(enable: bool):
	if enable==skin.riding: return
	if not skin.steed:
		skin.steed = preload("res://scripts/steed.gd").new()
		add_child(skin.steed)
		skin.steed.setup(skin)
	var lift := 0.
	if not enable:
		lift = clampf(skin.body.position.y,0.,1.22)
		skin.steed.dismount()
	else: skin.steed.summon()
	skin.riding = enable
	skin.anchored.fill(false)
	skin.motion("Idle",.12,1.)
	skin.altitude = lift
	skin.tuck = 0.
	velocity = Vector3.ZERO

func setup(who: int, spawn: Vector3, target: Vector3, health: float):
	id = who
	position = spawn
	dir = spawn.direction_to(target)
	rotation.y = atan2(dir.x,dir.z)
	hp = health
	max_hp = hp
	add_child(skin)
	skin.setup(id)

func progress() -> float:
	return clampf(timer/maxf(.001,duration),0.,1.)

func live_edge() -> bool:
	if state != "cut": return false
	var span: Vector2 = SWING[index]
	return progress() >= span.x and progress() <= span.y

func begin(mode: String, length: float, clip: String, blend: float):
	state = mode
	duration = length
	timer = 0.
	played = false
	drawn = false
	velocity = Vector3.ZERO
	struck.clear()
	skin.motion(clip,blend,skin.ap.get_animation(clip).length/length)

func cut(kind: int, to: Vector3, _level: int):
	index = kind
	begin("cut",DURATIONS[kind],CUTS[kind],.086 if kind!=3 else .119)
	var target := position.direction_to(to)
	if target.is_zero_approx(): target = dir
	dir = target.rotated(Vector3.UP,[-.13,.52,-.37,.66,.09,.015,-.13][index])
	travel = clampf(position.distance_to(to)-1.73,0.,[.84,.63,.88,.48,.58,3.8,4.68][index])
	if skin.riding:
		travel = clampf(position.distance_to(to)-1.87,0.,6.1 if kind==5 else (4.98 if kind==6 else 1.72))
	thrust = target*travel
	if kind==6: immunity = .55
	if kind == 3: immunity = .83
	if kind == 4: wait = duration+.88

func evade(movement: Vector3):
	begin("evade",.345,"Dodge",.092)
	dir = movement if skin.riding else -movement
	thrust = movement*(3.84 if skin.riding else 2.88)
	immunity = .35

func wound(amount: float, away: Vector3, big: bool):
	hp = maxf(hp-amount,0.)
	flash = .92
	show_bar = 2.
	wait = maxf(wait,.59)
	var killed := hp <= 0.
	if killed:
		if skin.riding: saddle(false)
		begin("dead",.91,"Death",.106)
	elif id==0 and state=="cut" and index==2 and progress()>.29:
		immunity = .56
		return
	else:
		begin("hurt",.365 if big else .25,"GuardBreak" if big else "Hit",.17 if id==0 else .13)
	dir = -away
	thrust = away*(.15 if killed else (.83 if big else .31))
	if id == 0: immunity = .72

func walk(move: Vector3, gaze: Vector3, dt: float):
	if state!="free": return
	if not gaze.is_zero_approx(): dir = gaze
	velocity = velocity.move_toward(move,dt*48.)

func advance(dt: float):
	last_pos = position
	timer += dt
	wait = maxf(0.,wait-dt)
	immunity = maxf(0.,immunity-dt)
	show_bar = maxf(0.,show_bar-dt)
	flash = maxf(0.,flash-dt*9.6)
	warning = 0.
	if state!="free" and state!="dead" and timer>=duration:
		state = "free"
		timer = 0.
	var u := progress()
	var last := maxf(0.,u-dt/maxf(duration,.001))
	if state!="dead":
		var speed := (12. if skin.riding else 17.) if id == 0 else 10.
		if state=="cut" and u>(.38 if skin.riding else .29): speed = 0.
		if state=="hurt": speed = 5.5
		rotation.y = rotate_toward(rotation.y,atan2(dir.x,dir.z),speed*dt)
	match state:
		"free":
			position += velocity*dt
		"cut":
			var start: float = [.13,.007,.29,.017,.42,.18,.08][index]
			var end: float = [.43,.23,.55,.28,.55,.46,.61][index]
			position += thrust*(smoothstep(start,end,u)-smoothstep(start,end,last))
			if index == 4:
				warning = smoothstep(.0,.36,u)*(1.-smoothstep(.42,.56,u))
		"evade": position += thrust*(smoothstep(.0,.86,u)-smoothstep(.0,.86,last))
		"hurt","dead":
			position += thrust*(pow(1.-last,3.)-pow(1.-u,3.))
	position = position.limit_length(6.18)

func animate(dt: float, level: int):
	if not skin.riding and skin.steed: skin.steed.dissolve(dt)
	previous_tip = skin.tip
	previous_hand = skin.hand
	var distance := position.distance_to(last_pos)
	step_length = 0.
	if state=="free":
		# Measure after pair separation, so a runner blocked at the rim idles.
		var speed := minf(distance/dt,velocity.length())
		var clip := "Idle"
		var rate := 1.
		if speed>.24 and not skin.riding:
			var backward := velocity.dot(global_basis.z)<-.05
			clip = "DuelMocapWalkBack" if backward else "DuelMocapRun"
			rate = speed/scale.x/(.63 if backward else 2.04) * 2./skin.body.scale.x
			footstep += distance
			if footstep >= 1.21:
				step_length = footstep
				footstep = 0.
		if skin.ap.current_animation != clip: skin.motion(clip,.115,1.)
		skin.ap.speed_scale = clampf(rate,.55,2.54)
	else:
		skin.ap.speed_scale = 1.
	# Anticipation holds the drawn-back pose. Accelerate only the brief
	# extension and slow the recovery, staying on the authored motion curve.
	if state=="cut" and index==4:
		var u := progress()
		skin.ap.speed_scale = .50 if u<.424 else (2.48 if u<.558 else 1.)
	skin.advance_motion(dt)
	# Short takeoffs with a folded leading leg, then a toe-led landing.
	# A cancelled attack descends from its current height instead of snapping.
	var u := progress()
	var peak := 0.
	var start := .025
	var end := .87
	if state=="cut":
		peak = [.066,.33,.477,.68,.087,0.,1.13][index]
		start = [.12,.06,.015,.055,.36,.1,.07][index]
		end = [.61,.855,.598,.891,.60,.7,.82][index]
	elif state=="evade": peak = .30
	var t := clampf((u-start)/(end-start),0.,1.)
	var arc := 4.*t*(1.-t)
	var lift := 0. if skin.riding else peak*arc
	skin.stride = minf(12.,distance/dt)
	skin.action = NAMES[index] if state=="cut" else state
	skin.phase_u = u
	skin.heading = thrust.normalized() if state=="evade" else dir
	skin.altitude = move_toward(skin.altitude,lift,dt*(7. if skin.action=="flight" else 4.38))
	skin.tuck = move_toward(skin.tuck,0. if skin.action in ["flight","c"] else clampf(lift*3.26,0.,1.)*arc,dt*8.1)
	landing = 0.
	if not flying and skin.altitude>.124: flying = true
	if flying and skin.altitude<.034:
		landing = 1.23 if state=="evade" else 1.59
		flying = false
	var fade := smoothstep(.68,1.26,timer) if state=="dead" else 0.
	skin.pose(dt,level if id==0 else 1,live_edge(),index==3,flash,warning,fade)
	if fade>=1.: hide()

func contact(other) -> Vector3:
	if not live_edge() or other.id in struck or other.immunity>0. or other.hp<=0.: return Vector3.ZERO
	if index==3:
		if position.distance_to(other.position) < 3.76 and progress()>.21:
			return other.position+Vector3.UP*1.07
		return Vector3.ZERO
	var center: Vector3 = other.skin.joint(0).origin
	var delta: Vector3 = other.position-position
	# The dash paints a narrow lane and the flying strike lands in a circle.
	if index==5:
		var front := thrust.normalized() if not thrust.is_zero_approx() else dir
		if delta.dot(front)>.0 and delta.length()<2.82 and delta.slide(front).length()<1.01: return center
		return Vector3.ZERO
	if index==6:
		if progress()>.53 and delta.length()<3.08: return center
		return Vector3.ZERO
	if skin.riding and delta.length()<2.84 and dir.dot(delta.normalized())>-.14 and progress()>.35: return center
	if other.skin.riding: center.y = 1.25
	# Intersect swept half-frames with the opponent's torso capsule, including
	# the inner part of the arc, so close targets cannot fall inside a ring.
	for n in [0.0,.5,1.0]:
		var tip := previous_tip.lerp(skin.tip,n)
		var root := previous_hand.lerp(skin.hand,n)
		var points := Geometry3D.get_closest_points_between_segments(root.lerp(tip,.18),tip,center-Vector3.UP*.49,center+Vector3.UP*.56)
		if points[0].distance_to(points[1]) < (.47 if id==0 else .345):
			return points[0].lerp(points[1],.5)
	return Vector3.ZERO
