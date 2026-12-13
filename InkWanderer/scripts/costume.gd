extends Node3D

const TravellingBody = preload("res://assets/traveller.glb")
const Ribbon = preload("res://scripts/ribbon.gd")
const BLACK = Color("171e20")
const TEAL = Color("397669")
const PAPER = Color("efe9d8")
const CINNABAR = Color("b02517")
const DULL = Color("646960")
const LEFT_PALM = Vector3(.00958,.05918,.00580)
const RIGHT_PALM = Vector3(.00888,.05496,-.00430)
# Only these joints receive global IK or saddle transforms. The imported
# clips key rotations and the root translation, not scale or bone lengths.
const SOLVED_JOINTS := [0,1,2,3,4,6,7,8,9,11,15,16,17,42,43,44]
var bind_offsets := PackedVector3Array()
var bind_scales := PackedVector3Array()
var sk: Skeleton3D
var ap: AnimationPlayer
var body: Node3D
var cloth := ShaderMaterial.new()
var metal := ShaderMaterial.new()
var shadow := ShaderMaterial.new()
var weapon: MeshInstance3D
var hat: MeshInstance3D
var scarf: MeshInstance3D
var sash: MeshInstance3D
var tails := ImmediateMesh.new()
var trail := Ribbon.new()
var reach: float
var hero: bool
var tip: Vector3
var hand: Vector3
var clock := 0.
var tail_dir := Vector3.ZERO
var shadow_node: MeshInstance3D
var soles: Array[MeshInstance3D] = []
var rise := 0.
var phase := 0.0
var fittings: ShaderMaterial
var lacquer: ShaderMaterial
var grip_axis := Vector3.ZERO
var planting := [Vector3.ZERO,Vector3.ZERO]
var anchored := [false,false]
var previous_pose: Array[Quaternion] = []
var source_hip: Vector3
var blend_duration := .0
var blend_clock := .0
var last_edge := Vector3.ZERO
var mirror := ShaderMaterial.new()
var echo: Array[MeshInstance3D] = []
var altitude := 0.
var tuck := 0.
var steed
var riding := false
var stride := 0.
var splash := true
var feet := preload("res://scripts/footwork.gd").new()
var action := "free"
var phase_u := 0.
var heading := Vector3.ZERO
const POINT = -.105
const CHEST = 12

func part(geometry: Mesh, mat: Material) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	m.mesh = geometry
	m.material_override = mat
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(m)
	return m

func setup(index: int):
	hero = index == 0
	reach = [1.97,1.64,1.78,1.71][index]
	body = TravellingBody.instantiate()
	add_child(body)
	body.scale = Vector3.ONE * [2.04,1.90,1.97,1.88][index]
	var skin: MeshInstance3D = body.find_children("*","MeshInstance3D")[0]
	cloth.shader = preload("res://shaders/cloth.gdshader")
	cloth.set_shader_parameter("linen",skin.get_active_material(0).albedo_texture)
	cloth.set_shader_parameter("hero",hero)
	cloth.set_shader_parameter("wash",[.0,.07,-.075,.18][index])
	skin.material_override = cloth
	sk = body.find_children("*","Skeleton3D")[0]
	for i in sk.get_bone_count():
		var bind := sk.get_bone_rest(i)
		bind_offsets.append(bind.origin)
		bind_scales.append(bind.basis.get_scale())
	ap = body.find_children("*","AnimationPlayer")[0]
	ap.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	for key in ["Idle","DuelMocapRun","DuelMocapWalkBack"]:
		ap.get_animation(key).loop_mode = Animation.LOOP_LINEAR
	ap.play("Idle")
	ap.advance(index*.217)
	metal.shader = preload("res://shaders/fittings.gdshader")
	fittings = metal.duplicate()
	lacquer = metal.duplicate()
	lacquer.set_shader_parameter("woven",true)
	if hero:
		hat = part(turn([
			[0.,.397,BLACK],[.07,.389,BLACK],[.085,.367,DULL],[.115,.33,BLACK],
			[.149,.302,Color("45504a")],[.327,.187,Color("273833")],
			[.452,.135,Color("424943")],[.47,.134,BLACK],[.475,.116,BLACK],
			[.451,.113,Color("958575")],[.447,.118,BLACK],[.24,.182,BLACK],[0.,.32,BLACK]
		],80,.27),lacquer)
	var collar: Color = CINNABAR if hero else [BLACK,Color("282d2b"),Color("253331"),Color("4d5152")][index]
	scarf = part(turn([[.085,.115,BLACK],[.145,.072,collar.darkened(.25)],[.183,.032,collar],
		[.205,-.018,collar.darkened(.16)],[.196,-.055,collar],[.22,-.094,collar.darkened(.45)]],24,.5),fittings)
	var blade := ImmediateMesh.new()
	var ferrule := TEAL if hero else Color("884036")
	var neck := reach-(.82 if hero else .39)
	turn([[.01,-.72,BLACK],[.036,-.67,DULL],[.036,-.591,BLACK],[.025,-.58,BLACK],
		[.023,neck-.15,BLACK],[.038,neck-.12,ferrule],[.038,neck-.053,ferrule],
		[.049,neck-.046,PAPER],[.063,neck,BLACK],[.052,neck+.042,BLACK]],10,.16,blade)
	# Faceted crescent profile with a dark spine and a slim reflective edge.
	var widths = [.048,.088,.116,.137,.139,.096,.0] if hero else [.02,.062,.05,.032,.0]
	for side in [-1,1]:
		for j in 3:
			blade.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
			for i in widths.size():
				var u := float(i)/(widths.size()-1)
				var w: float = widths[i]
				var bow := u*u*u*(POINT if hero else .017)
				for k in [j,j+1]:
					blade.surface_set_color([BLACK,Color("1e3c38"),PAPER,Color("f9fcf2")][k])
					blade.surface_add_vertex(Vector3(bow+w*[-.57,.22,.65,1.][k],lerpf(neck,reach,u),side*w*[0.,.34,.06,0.][k]))
			blade.surface_end()
	weapon = part(blade,metal)
	sash = part(tails,fittings)
	add_child(trail)
	trail.setup(not hero)
	shadow.shader = preload("res://shaders/footprint.gdshader")
	var ground := PlaneMesh.new()
	ground.size = Vector2(2.12,1.14)
	shadow_node = part(ground,shadow)
	shadow_node.position.y = .015
	for foot in 2:
		var imprint := PlaneMesh.new()
		imprint.size = Vector2(.46,.71)
		soles.append(part(imprint,shadow))
	mirror.shader = preload("res://shaders/mirror.gdshader")
	mirror.render_priority = -10
	mirror.set_shader_parameter("tone",Vector3(.091,.139,.136))
	for node in [skin,scarf,weapon,sash,hat]:
		if not node: continue
		var ref := MeshInstance3D.new()
		ref.mesh = node.mesh
		ref.material_override = mirror
		ref.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		node.add_child(ref)
		if node==skin:
			ref.skin = skin.skin
			ref.skeleton = ref.get_path_to(sk)
		ref.extra_cull_margin = 5.
		echo.append(ref)
	pose(.001,0,false,false,0.,0.,0.)

func water(enabled: bool):
	splash = enabled
	for ref in echo: ref.visible = enabled

func turn(profile: Array, sections: int, contrast: float, shape := ImmediateMesh.new()) -> ImmediateMesh:
	shape.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in sections:
		for j in range(1,profile.size()):
			for corner in [0,1,2,2,1,3]:
				var u := float(i+corner%2)/sections
				var a := u*TAU
				var line: Array = profile[j-1+int(corner>1)]
				shape.surface_set_color(line[2]*(1.+contrast*cos(a-1.)))
				shape.surface_set_uv(Vector2(u,line[1]))
				shape.surface_add_vertex(Vector3(line[0]*cos(a),line[1],line[0]*sin(a)))
	shape.surface_end()
	return shape

func motion(clip: String, blend: float, rate: float):
	# Snapshot the displayed pose, including any interrupted transition.
	previous_pose.clear()
	for i in sk.get_bone_count():
		var q := sk.get_bone_pose_rotation(i)
		previous_pose.append(q)
	source_hip = sk.get_bone_pose_position(0)
	blend_clock = 0.
	blend_duration = blend
	ap.play(clip,0.,rate)

func advance_motion(dt: float):
	# Decomposing a solved global pose leaves small local scale and
	# translation changes. Never feed those back into the next solve.
	# Keep animated root motion and the rotation snapshot used for blending.
	for joint_id in SOLVED_JOINTS:
		sk.set_bone_pose_scale(joint_id,bind_scales[joint_id])
		if joint_id!=0:
			sk.set_bone_pose_position(joint_id,bind_offsets[joint_id])
	ap.advance(dt)
	if previous_pose.is_empty(): return
	blend_clock += dt
	var u := smoothstep(0.,blend_duration,blend_clock)
	sk.set_bone_pose_position(0,source_hip.lerp(sk.get_bone_pose_position(0),u))
	var last := smoothstep(0.,blend_duration,blend_clock-dt)
	var weight := clampf((u-last)/maxf(.0001,1.-last),0.,1.)
	for i in sk.get_bone_count():
		var target := sk.get_bone_pose_rotation(i)
		# Interpolate from the last visible pose. Incremental weights prevent
		# a quaternion hemisphere flip midway through a spin interruption.
		var q := previous_pose[i].slerp(target,weight).normalized()
		sk.set_bone_pose_rotation(i,q)
		previous_pose[i] = q
	if u>=1.: previous_pose.clear()

func joint(idx: int) -> Transform3D:
	return sk.global_transform * sk.get_bone_global_pose(idx)

# Two-link correction. Keep both segment lengths, the animated elbow /
# knee bend plane and the original wrist or ankle orientation.
func plant(first: int, world: Vector3):
	var start := sk.get_bone_global_pose(first)
	var mid := sk.get_bone_global_pose(first+1)
	var end := sk.get_bone_global_pose(first+2)
	var a := mid.origin-start.origin
	var b := end.origin-mid.origin
	var aim := sk.to_local(world)-start.origin
	var distance := clampf(aim.length(),absf(a.length()-b.length())+.0001,a.length()+b.length()-.0001)
	var n := aim.normalized()
	var pole := a.slide(n)
	if pole.length_squared()<.000001: return
	var h := (a.length_squared()-b.length_squared()+distance*distance)/(2.*distance)
	var upper := n*h+pole.normalized()*sqrt(maxf(0.,a.length_squared()-h*h))
	var lower := n*distance-upper
	start.basis = Basis(Quaternion(a.normalized(),upper.normalized()))*start.basis
	mid.basis = Basis(Quaternion(b.normalized(),lower.normalized()))*mid.basis
	mid.origin = start.origin+upper
	end.origin = mid.origin+lower
	sk.set_bone_global_pose(first,start)
	sk.set_bone_global_pose(first+1,mid)
	sk.set_bone_global_pose(first+2,end)

func settle_feet():
	var stepping := ap.current_animation in ["DuelMocapWalkBack","DuelMocapRun"]
	for f in 2:
		var ankle := joint(3+f*5).origin
		var toe := joint(4+f*5).origin
		var low := minf(ankle.y-.116,toe.y-.018)
		if stepping and low<.016 and not anchored[f]:
			planting[f] = ankle
			anchored[f] = true
		elif not stepping or low>.073: anchored[f] = false
		var goal := ankle
		if anchored[f]:
			var drift: Vector3 = (planting[f]-ankle).slide(Vector3.UP)
			goal += drift.limit_length(.152)*(1.-smoothstep(.021,.073,low))
		goal.y -= minf(low,0.)
		if ankle.distance_squared_to(goal)>.00001:
			plant(1+f*5,goal)

func pose(dt: float, ink: int, slash: bool, wave: bool, flash: float, windup: float, fade: float):
	clock += dt
	# Sample after the animation blend and collision correction. Use the lower
	# of the ankle and toe contacts, with bounded correction on airborne frames.
	if riding:
		steed.advance(dt,stride,action in ["lunge","flight","evade"],splash)
	else:
		body.position.y = rise
		var sole := minf(minf(joint(3).origin.y,joint(8).origin.y)-.115,minf(joint(4).origin.y,joint(9).origin.y)-.021)
		var wanted := clampf(rise-sole,-.073,.096)
		if ap.assigned_animation == "Death": wanted = 0.
		if ap.current_animation == "DuelMocapRun": wanted = maxf(wanted,-.011)
		rise = move_toward(rise,wanted,dt*2.8)
		body.position.y = rise
		if ap.assigned_animation != "Death": settle_feet()
		feet.apply(self,action,phase_u,heading,dt)
		body.position.y += altitude
		if tuck>.001:
			var turn := (joint(1).origin-joint(6).origin).slide(Vector3.UP).normalized()
			var support := Vector3.UP.cross(turn)
			plant(1,joint(3).origin+(Vector3.UP*.26-support*.22)*tuck)
			plant(6,joint(8).origin+(Vector3.UP*.094+support*.117)*tuck)
	mirror.set_shader_parameter("clock",clock)
	mirror.set_shader_parameter("opacity",1.-fade)
	hand = joint(44)*RIGHT_PALM
	var span := joint(17)*LEFT_PALM-hand
	var axis := span.normalized()
	if grip_axis.length_squared()>.9 and axis.length_squared()>.9:
		var angle := grip_axis.angle_to(axis)
		var allowed := dt*(19. if slash else 15.)
		if angle>allowed:
			# A cancellation can briefly cross the two palms. Transport the
			# grip and re-solve the forearms instead of flipping the blade.
			axis = grip_axis.slerp(axis,allowed/angle).normalized()
			var delta := axis*clampf(span.length(),.22,.48)-span
			plant(42,joint(44).origin-delta*.36)
			hand = joint(44)*RIGHT_PALM
			plant(15,hand+axis*clampf(span.length(),.22,.48)-joint(17).basis*LEFT_PALM)
	grip_axis = axis
	# Local +X is the broad, pale convex edge. Solve roll against the
	# *animated* chest, including turns where actor forward is misleading.
	var radial := (hand-joint(CHEST).origin).slide(axis)
	var prior := last_edge.slide(axis).normalized()
	var outside := radial.normalized()
	if radial.length_squared()<.000001:
		outside = prior if not prior.is_zero_approx() else global_basis.x.slide(axis).normalized()
	var edge := outside
	if hero and not prior.is_zero_approx():
		var arc := prior.signed_angle_to(outside,axis)
		var turn := clampf(arc,-14.*dt,14.*dt)
		# Preserve continuity at axial alignment while never permitting an
		# inward-facing edge. Curvature tips back toward the dark spine.
		var residual := clampf(arc-turn,-1.18,1.18)
		edge = outside.rotated(axis,-residual)
	last_edge = edge.normalized()
	weapon.global_transform = Transform3D(Basis(last_edge,axis,last_edge.cross(axis)),hand)
	tip = weapon.to_global(Vector3(POINT if hero else .017,reach,0.))
	trail.draw_tick(dt,slash,hand,tip,ink,wave)
	var head := joint(39)
	if hero:
		hat.global_position = head.origin
		hat.global_basis = Basis(Quaternion(Vector3.UP,head.basis.y.normalized()).slerp(Quaternion.IDENTITY,.52))
		hat.global_position.y += .019
	scarf.global_transform = joint(38).orthonormalized()
	flow(dt,slash)
	var hip := joint(0).origin
	shadow_node.global_position = Vector3(hip.x,.015,hip.z)
	for f in 2:
		var toe := joint(4+f*5).origin
		var ankle := joint(3+f*5).origin
		var foot := toe.lerp(ankle,.26)
		soles[f].global_position = Vector3(foot.x,.017,foot.z)
		soles[f].global_rotation.y = atan2(toe.x-ankle.x,toe.z-ankle.z)
		soles[f].scale = Vector3.ONE*clampf(1.33-foot.y*4.,.01,1.)
	shadow.set_shader_parameter("strength",(1.-fade)*clampf(.69-altitude*.71,.22,.69))
	cloth.set_shader_parameter("flash",flash*.82)
	fittings.set_shader_parameter("flash",flash*.82)
	lacquer.set_shader_parameter("flash",flash*.65)
	cloth.set_shader_parameter("charge",windup)
	cloth.set_shader_parameter("fade",fade)
	metal.set_shader_parameter("charge",windup)
	if fade > 0.0:
		weapon.visible = fade < .24
		scarf.visible = fade < .36
		sash.visible = fade < .25
		if hero: hat.visible = fade < .38

func flow(dt: float, slash: bool):
	# Two offset cloth edges follow the neck; the lagging ends inherit the
	# previous heading and lift while sprinting or turning.
	var across := (joint(15).origin-joint(42).origin).slide(Vector3.UP).normalized()
	var back := -global_basis.z
	if ap.current_animation == "RPGSpin":
		var amount := sin(PI*clampf(ap.current_animation_position/.667,0.,1.))
		back = back.rotated(Vector3.UP,back.signed_angle_to(-across.cross(Vector3.UP),Vector3.UP)*amount)
	var running := (riding and stride>1.) or ap.current_animation == "DuelMocapRun" or ap.current_animation == "Dodge"
	var lift := maxf(float(slash or running),tuck)
	phase = lerpf(phase,lift,1.-exp(-dt*9.))
	var draft := (back+Vector3(-.74,0,.06)).normalized()
	if tail_dir.is_zero_approx(): tail_dir = draft
	tail_dir = tail_dir.lerp(draft,1.-exp(-dt*5.))
	var neck := to_local(scarf.global_position)
	var hip := to_local(joint(0).origin)
	tails.clear_surfaces()
	for n in (2 if riding else (5 if hero else 1)):
		var ribbon := n<2
		var side := -1 if n%2 else 1
		var span := 1.34-.29*n if ribbon else .78
		var wide := .108 if ribbon else .31
		var col := CINNABAR if n==0 else Color("7c1d14")
		if not hero:
			span = .42
			col = Color("323436")
		tails.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
		for j in 15:
			var u := j/14.
			var a := 8.*clock+n*2.7-u*6.
			var offset := (global_basis.inverse()*tail_dir).lerp(global_basis.inverse()*back,.82*(1.-u))
			var p: Vector3
			var cross: Vector3
			if ribbon:
				p = neck + Vector3(0,0,-.085)+offset*u*span*(.80+phase*.37)
				p += Vector3(u*(.13*side+.137*sin(a)),.07-u*span*(.51-phase*.48)+.103*u*cos(a),0)
				cross = Vector3(cos(a*.64),.78,sin(a*.64)*.62).normalized()
			else:
				var shift := float(n-3)
				p = hip+Vector3(shift*(.14+.122*u),.092,-.178+.048*absf(shift))
				p += offset*(.19+.47*phase)*u+Vector3(.058*sin(a)*u,-span*u*(1.-.31*phase)+u*.072*sin(a),0)
				cross = Vector3(1.,.07*cos(a),.39*shift).normalized()
				col = Color("fbf6e6").lerp(Color("16423c"),smoothstep(.31,.97,u+.074*cos(a*2.)))
				if j==13: col = BLACK
			for s in [-1,1]:
				tails.surface_set_color(col*(.89+.11*cos(a+s)))
				var point: Vector3 = p+cross*wide*s*(.6-.22*u)*(1.-.73*pow(u,9.) if ribbon else 1.)
				point.y = maxf(point.y,.025)
				tails.surface_add_vertex(point)
		tails.surface_end()
