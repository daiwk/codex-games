extends RefCounted

# Lower-body choreography in metres for the 2.04 scale rig.
# X points to the performer's left, Y is clearance above the floor and Z
# points along the strike. The contact plane is sampled before any jump.
var previous := ""
var last_phase := 1.
var launch := Vector3.ZERO
var support := Vector3.ZERO
var landed := false

func arc(start: float, end: float, u: float) -> float:
	var t := clampf((u-start)/(end-start), 0., 1.)
	return sin(PI*t) ** 2

func apply(skin, action: String, progress: float, direction: Vector3, dt: float) -> void:
	var u := clampf(progress, 0., 1.)
	var base: Vector3 = skin.global_position
	if action != previous or u < last_phase:
		launch = base
		landed = false
	previous = action
	last_phase = u
	if dt <= 0.: return

	var pelvis: Transform3D = skin.joint(0)
	var forward: Vector3 = skin.global_basis.z.normalized()
	var intended := direction.slide(Vector3.UP).normalized()
	if action == "evade": intended = -intended
	if not intended.is_zero_approx():
		var angle := forward.signed_angle_to(intended, Vector3.UP)
		forward = forward.rotated(Vector3.UP,clampf(angle,-.48,.48))
	var size: float = skin.sk.global_basis.x.length()/2.04
	var weight: float
	var hip: Vector3
	var left: Vector3
	var right: Vector3
	var turnout := Vector2(.15,-.84)
	var plant_at := 1.
	var pivot := base
	var keep_rear := 0.
	var return_step := Vector2.ZERO

	match action:
		"lunge", "enemy":
			# Shift back, lift the leading knee, drive off the supporting
			# foot, then settle into a deep bow with a long trailing leg.
			var fast := action == "lunge"
			var start := .18 if fast else .42
			plant_at = .46 if fast else .55
			var push := smoothstep(start,plant_at,u)
			var gather := arc(start-.12,plant_at,u)
			weight = smoothstep(0.,start,u)*(1.-smoothstep(.72,1.,u))
			hip = Vector3(-.079,.846,-.113).lerp(Vector3(.053,.695,.149),push)
			left = Vector3(.33,.0,-.075).lerp(Vector3(.235,0,.572),push)
			right = Vector3(-.278,.0,-.266).lerp(Vector3(-.252,0,-.56),push)
			left.y = gather*.225 + arc(.735,1.,u)*.165
			right.y = arc(start,plant_at,u)*(.157 if fast else .087)
			return_step = Vector2(.586,.754) if fast else Vector2(.61,.76)
			keep_rear = 1.-smoothstep(start+.043,plant_at,u)
		"a":
			# Lateral step through the first cut.
			plant_at = .45
			var drive := smoothstep(.208,plant_at,u)
			weight = smoothstep(.02,.294,u)*(1.-smoothstep(.705,1.,u))
			hip = Vector3(-.033,.876,.0).lerp(Vector3(.186,.757,.175),drive)
			left = Vector3(.404,0,-.126).lerp(Vector3(.552,0,.477),drive)
			right = Vector3(-.322,0,-.18).lerp(Vector3(-.451,0,-.298),drive)
			left.y = .152*arc(.075,.458,u)+.118*arc(.71,.98,u)
			right.y = .093*arc(.194,.523,u)
			return_step = Vector2(.55,.728)
			turnout = Vector2(.594,-.97)
			keep_rear = 1.-smoothstep(.14,.43,u)
		"c", "flight":
			# One knee leads through the apex. Open the stance *before*
			# touchdown so the downward cut ends in a bent-knee landing.
			var flying := action == "flight"
			plant_at = .81 if flying else .59
			var land := smoothstep(plant_at-.295,plant_at+.018,u)
			weight = smoothstep(.005,.235,u)*(1.-smoothstep(.856 if flying else .74,1.,u))
			hip = Vector3(.0,.947,-.046).lerp(Vector3(.066,.688,.13),land)
			var fold := arc(.06,plant_at-.02,u)
			left = Vector3(.247,.31+.173*fold,.063+.18*fold).lerp(Vector3(.283,0,.536),land)
			right = Vector3(-.233,.2+.149*fold,-.574-.149*fold).lerp(Vector3(-.34,0,-.499),land)
			left.y += arc(.855 if flying else .773,1.,u)*.134
			return_step = Vector2(.70,.852) if flying else Vector2(.616,.778)
		"b", "skill":
			# Use the turning pelvis as a frame. A fixed world-space pole
			# would force the knees backwards halfway through the spin.
			var across: Vector3 = skin.joint(1).origin-skin.joint(6).origin
			forward = across.cross(Vector3.UP).normalized()
			pivot = pelvis.origin.slide(Vector3.UP) + Vector3.UP*base.y
			var sweep := arc(.04,.93,u)
			weight = smoothstep(.008,.265,u)*(1.-smoothstep(.69,.987,u))
			hip = Vector3(.0,.815+sweep*.086,.0)
			left = Vector3(.258+.237*sweep,.101*sweep,.294)
			right = Vector3(-.384,.315*sweep,-.464)
			turnout = Vector2(.41,-.61)
		"evade":
			var recoil := smoothstep(.14,.79,u)
			weight = smoothstep(.025,.29,u)*(1.-smoothstep(.755,1.,u))
			hip = Vector3(.141-.246*recoil,.78,-.16)
			left = Vector3(.492,.17,.329)
			right = Vector3(-.462,.064,-.58)
			turnout = Vector2(.65,-.61)
		_:
			return
	if weight < .0001: return
	# Recover in two steps. The back foot bears weight before the
	# forward foot comes off the ground, even after a high landing.
	if return_step.y > 0.:
		var recover := smoothstep(return_step.x,return_step.y,u)
		right = right.lerp(Vector3(-.274,0,-.161),recover)
		right.y += .119*arc(return_step.x,return_step.y,u)
		turnout.y = lerpf(turnout.y,-.42,recover)
	var frame := Basis(Vector3.UP.cross(forward),Vector3.UP,forward)*size
	if not landed and u >= plant_at:
		support = base
		landed = true
	# Hold both contacts in world space under small separation corrections.
	# Large knockbacks and turns release the foot instead of stretching a leg.
	var drift := (support-base).limit_length(.079*size) if landed else Vector3.ZERO
	var l_goal := pivot + frame*left + drift
	var r_goal := pivot + frame*right + drift
	if keep_rear > .0:
		var planted := launch+frame*Vector3(-.274,0,-.215)
		r_goal += (planted-r_goal).slide(Vector3.UP).limit_length(size*.15)*keep_rear

	var shift := (pivot+frame*hip-pelvis.origin)*weight
	pelvis.origin += shift
	var inv: Transform3D = skin.sk.global_transform.affine_inverse()
	skin.sk.set_bone_global_pose(0,inv*pelvis)
	leg(skin,inv,1,shift,l_goal,forward.rotated(Vector3.UP,turnout.x),weight)
	leg(skin,inv,6,shift,r_goal,forward.rotated(Vector3.UP,turnout.y),weight)

# Analytic two-segment solve with a toe-driven knee pole. Transform all
# joints in world space, preserving the animation's lengths, twist and roll.
func leg(skin, inv: Transform3D, first: int, shift: Vector3, goal: Vector3, heading: Vector3, weight: float) -> void:
	var hip: Transform3D = skin.joint(first)
	var knee: Transform3D = skin.joint(first+1)
	var foot: Transform3D = skin.joint(first+2)
	var toe: Vector3 = skin.joint(first+3).origin-foot.origin
	goal.y += maxf(.116,.021-toe.y)
	goal = (foot.origin-shift).lerp(goal,weight)
	var thigh := knee.origin-hip.origin
	var shin := foot.origin-knee.origin
	var target := goal-hip.origin
	var reach := clampf(target.length(),absf(thigh.length()-shin.length())+.001,thigh.length()+shin.length()-.001)
	var axis := target.normalized()
	var along := (thigh.length_squared()-shin.length_squared()+reach*reach)/(2.*reach)
	var bend := sqrt(maxf(0.,thigh.length_squared()-along*along))
	var from_pose := thigh.slide((thigh+shin).normalized()).normalized()
	var pole := from_pose.lerp(heading,weight).slide(axis).normalized()
	if pole.is_zero_approx(): pole = heading.slide(axis).normalized()
	var upper := axis*along+pole*bend
	var lower := axis*reach-upper
	hip.basis = Basis(Quaternion(thigh.normalized(),upper.normalized()))*hip.basis
	knee.basis = Basis(Quaternion(shin.normalized(),lower.normalized()))*knee.basis
	knee.origin = hip.origin+upper
	foot.origin = knee.origin+lower
	var yaw := toe.slide(Vector3.UP).signed_angle_to(heading,Vector3.UP)
	foot.basis = Basis(Vector3.UP,weight*yaw)*foot.basis
	skin.sk.set_bone_global_pose(first,inv*hip)
	skin.sk.set_bone_global_pose(first+1,inv*knee)
	skin.sk.set_bone_global_pose(first+2,inv*foot)
