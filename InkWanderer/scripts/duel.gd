extends "res://scripts/fighter.gd"

const Look = preload("res://scripts/boss_look.gd")
const SIGNS = {"rush":"断流","sweep":"横江","nova":"墨劫"}
var regalia := Look.new()
var pattern := ""
var aim := Vector3.ZERO
var source := Vector3.ZERO
var sequence := 0
var exposed := 0.
var furious := false
var tell := -1.

func enter(p: Vector3, target: Vector3, health: float):
	scale = Vector3.ONE*1.27
	setup(3,p,target,health)
	add_child(regalia)
	regalia.setup(skin)
	wait = .55

# Lock the line before the warning starts. It never tracks a dodge.
func pursue(player, audio):
	if hp<=0. or player.hp<=0. or state!="free": return
	var delta: Vector3 = player.position-position
	var gap := delta.length()
	var next: String = ["rush","sweep","nova","sweep","rush","nova"][sequence%6]
	if gap>4.65: next = "rush"
	aim = delta.normalized()
	if exposed>0.:
		walk(Vector3.ZERO,aim,1./60.)
		return
	var near := 6.55 if next=="rush" else (4.62 if next=="nova" else 3.15)
	if gap>near:
		walk(aim*(4.75 if furious else 3.5),aim,1./60.)
		return
	walk(Vector3.ZERO,aim,1./60.)
	if wait>0. or global_basis.z.normalized().dot(aim)<.985: return
	sequence += 1
	source = position
	pattern = next
	rotation.y = atan2(aim.x,aim.z)
	begin("tell",(.82 if next=="rush" else (1.13 if next=="nova" else .72))*(.77 if furious else 1.),"Idle",.125)
	audio.play("enemy")

func advance(dt: float):
	exposed = maxf(0.,exposed-dt)
	if state=="tell" and timer+dt>=duration:
		var rush := pattern=="rush"
		index = 5 if rush else (6 if pattern=="nova" else 3)
		begin("cut",.73 if rush else (.93 if pattern=="nova" else .79),CUTS[index],.105)
		thrust = aim*6.4 if rush else Vector3.ZERO
		wait = duration+(.56 if furious else .84)
		exposed = wait
	super.advance(dt)
	tell = progress() if state=="tell" else -1.
	if tell>=0.: warning = .35+tell*.64

func wound(amount: float, away: Vector3, big: bool):
	if amount>=hp:
		super.wound(amount,away,big)
		tell = -1.
		return
	# A punish window after each committed pattern. Incoming hits cannot
	# move an already painted warning, nor chain-stun the boss.
	hp -= amount*(1.25 if state=="free" and exposed>0. else 1.)
	hp = maxf(hp,0.)
	flash = .89
	if hp==0.:
		super.wound(0.,away,big)
		tell = -1.
	if not furious and hp<max_hp*.5:
		furious = true
		sequence = 2

func live_edge() -> bool:
	if state!="cut": return false
	var u := progress()
	if pattern=="rush": return u>=.18 and u<=.51
	if pattern=="nova": return u>=.49 and u<=.62
	return u>.17 and u<.36

func contact(other) -> Vector3:
	if not live_edge() or other.id in struck or other.hp<=0.: return Vector3.ZERO
	var delta: Vector3 = other.position-position
	var reach := 5. if pattern=="nova" else 3.6
	if pattern=="rush":
		var projected: float = (other.position-source).dot(aim)
		if projected<0. or projected>7.: return Vector3.ZERO
		if absf(delta.dot(aim))>2.08 or delta.slide(aim).length()>1.2: return Vector3.ZERO
	elif delta.length()>reach: return Vector3.ZERO
	if other.immunity>0.:
		struck.append(other.id)
		return Vector3.ZERO
	return other.skin.joint(0).origin
