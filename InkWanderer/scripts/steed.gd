extends Node3D

## Horse, saddle and rider are sampled together before the hands and trail.
## No deferred attachments or autonomous animation tick during hit-stop.
const HORSE := preload("res://assets/mounts/horse.glb")
const TACK := preload("res://assets/mounts/saddle.glb")
const WASH := preload("res://shaders/steed.gdshader")
const BACK := Vector3(.00068, 1.59989, -.18)
const SEAT := Vector3(0, .21308, .075)
const NECK := [5,6,7,8]
const HOOVES := ["FF.L", "FF.R", "FFB.L", "FFB.R"]

var seat := Vector3.ZERO
var emerge := 1.
var sink := 0.

# Rise with the ink splash. Keep the rider attached to the moving socket.
func summon() -> void:
	emerge = 0.
	sink = 0.

func dissolve(dt: float) -> void:
	if sink<=0.: return
	sink = maxf(0.,sink-dt)
	position.y = -2.74*smoothstep(.0,.19,.19-sink)
	for ref in _reflections: ref.visible = false
	if sink<=0.:
		hide()
		position.y = 0.
var contacts: Array[Vector3] = []
var _skin
var _rig: Skeleton3D
var _rider: Skeleton3D
var _ap: AnimationPlayer
var _saddle: Node3D
var _socket: int
var _fit: Transform3D
var _hooves: Array[int] = []
var _planted := [true,true,true,true]
var _reflections: Array[MeshInstance3D] = []
var _pace := 0.
var _lean := 0.
var _duck := 0.
var _cord := ImmediateMesh.new()
var _head_rest: Transform3D
var _prints: Array[MeshInstance3D] = []


func setup(skin) -> void:
	hide()
	_skin = skin
	_rider = skin.sk
	var horse := HORSE.instantiate()
	add_child(horse)
	_rig = horse.find_children("*", "Skeleton3D")[0]
	_ap = horse.find_children("*", "AnimationPlayer")[0]
	_ap.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	for key in ["Idle", "Walk", "Gallop"]:
		_ap.get_animation(key).loop_mode = Animation.LOOP_LINEAR
	_ap.play("Idle")
	_ap.advance(0.)
	_socket = _rig.find_bone("MountSaddle")
	_fit = _rig.get_bone_global_rest(_socket).affine_inverse() * Transform3D(Basis.IDENTITY, BACK)
	for key in HOOVES:
		_hooves.append(_rig.find_bone(key))
	_saddle = Node3D.new()
	add_child(_saddle)
	var leather := TACK.instantiate()
	_saddle.add_child(leather)
	leather.position = Vector3(0,.03,.075)
	_paint(horse, false)
	_paint(leather, true)
	_head_rest = _rig.get_bone_global_rest(8).affine_inverse()
	var reins := MeshInstance3D.new()
	reins.mesh = _cord
	reins.material_override = skin.fittings
	reins.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(reins)
	for i in 4:
		var print_mesh := PlaneMesh.new()
		print_mesh.size = Vector2(.46,.63)
		var hoof := MeshInstance3D.new()
		hoof.mesh = print_mesh
		hoof.material_override = skin.shadow
		hoof.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(hoof)
		_prints.append(hoof)

func _paint(root: Node3D, saddle: bool) -> void:
	var part: MeshInstance3D = root if root is MeshInstance3D else root.find_children("*","MeshInstance3D")[0]
	var wash := ShaderMaterial.new()
	wash.shader = WASH
	wash.set_shader_parameter("coat", part.get_active_material(0).albedo_texture)
	wash.set_shader_parameter("saddle", saddle)
	part.material_override = wash
	part.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var reflection := MeshInstance3D.new()
	reflection.mesh = part.mesh
	reflection.material_override = _skin.mirror
	reflection.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	part.add_child(reflection)
	if not saddle:
		reflection.skin = part.skin
		reflection.skeleton = reflection.get_path_to(_rig)
	reflection.extra_cull_margin = 5.
	_reflections.append(reflection)

func dismount() -> void:
	sink = .19
	contacts.clear()
	_skin.body.position = Vector3.ZERO
	_skin.shadow_node.scale = Vector3.ONE
	_lean = 0.
	_pace = 0.
	_planted.fill(true)
	_duck = 0.
	_ap.play("Idle",0.)
	_ap.advance(0.)

func advance(dt: float, speed: float, charge: bool, water: bool) -> void:
	show()
	emerge = minf(1.,emerge+dt/.245)
	position.y = -.93*(1.-smoothstep(.0,.88,emerge)) + .07*sin(emerge*PI)
	contacts.clear()
	for ref in _reflections: ref.visible = water
	_pace = lerpf(_pace, absf(speed), 1. - exp(-dt * 14.))
	var gait := "Idle"
	var rate := .86
	if _pace > 2.82 or (charge and speed > 1.5):
		gait = "Gallop"
		rate = clampf(_pace/4.42,.81,1.85)
	elif _pace > .16:
		gait = "Walk"
		rate = clampf(_pace/1.33,.48,1.47)
	if _ap.current_animation != gait:
		_ap.play(gait,.13)
	_ap.speed_scale = rate
	# Neck bends are a one-frame overlay. The horse animates translations
	# but has no scale tracks to erase scale drift from the previous bend.
	for joint in NECK:
		_rig.set_bone_pose_scale(joint,_rig.get_bone_rest(joint).basis.get_scale())
	_ap.advance(dt)
	# Lower the poll under sweeping strikes. Load from the withers, not the
	# muzzle, so the bridle and the head follow the same articulated chain.
	var phase: float = _skin.phase_u
	var sweep := 0.
	if _skin.action in ["a","b","skill","lunge"]:
		sweep = smoothstep(0.,.145,phase) * (1.-smoothstep(.78,1.,phase))
	_duck = move_toward(_duck,sweep,dt*13.)
	for joint in NECK:
		var neck := _rig.get_bone_global_pose(joint)
		var nod: float = [.449,.205,-.09,-.30][joint-5]
		neck.basis = Basis(Vector3.RIGHT,nod*_duck) * neck.basis
		_rig.set_bone_global_pose(joint,neck)
	_saddle.global_transform = _rig.global_transform * _rig.get_bone_global_pose(_socket) * _fit
	seat = _saddle.to_global(SEAT)
	_lean = lerpf(_lean, minf(_pace*.025,.148) + (.11 if charge else 0.), 1. - exp(-dt*10.))
	_pose()
	_tack()
	_skin.shadow_node.scale = Vector3(.84,1.,2.38)
	for i in 4:
		var hoof := _rig.to_global(_rig.get_bone_global_pose(_hooves[i]).origin)
		var h := hoof.y - global_position.y
		_prints[i].global_position = Vector3(hoof.x,global_position.y+.014,hoof.z)
		_prints[i].scale = Vector3.ONE * clampf(1.-smoothstep(.09,.27,h),.01,1.)
		if h > .172:
			_planted[i] = false
		elif h < .116 and not _planted[i]:
			_planted[i] = true
			if _pace > .39:
				contacts.append(Vector3(hoof.x,global_position.y,hoof.z))

func _pose() -> void:
	var hip := _rider.get_bone_global_rest(0)
	var spine := _rider.get_bone_global_pose(11)
	spine.origin += hip.origin - _rider.get_bone_global_pose(0).origin
	spine.basis = Basis(Vector3.RIGHT,_lean - _duck * (.166 if _skin.action=="lunge" else .085)) * spine.basis
	_rider.set_bone_global_pose(0,hip)
	_rider.set_bone_global_pose(11,spine)
	_skin.body.position += _skin.to_local(seat) - _skin.to_local(_rider.to_global(hip.origin))
	# Spread the knees beyond the saddle panels while retaining bone lengths.
	for i in 2:
		var first := 1 + i*5
		var side := 1. if i == 0 else -1.
		_aim(first,Vector3(side*.71,-.35,.61))
		_aim(first+1,Vector3(side*.08,-.98,-.25))
		var turn := _aim(first+2,Vector3(side*.14,-.11,1.))
		_rotate(first+3,turn)

func _aim(index: int, heading: Vector3) -> Basis:
	var start := _rider.get_bone_global_rest(index).origin
	var end := _rider.get_bone_global_rest(index+1).origin
	var rotation_delta := Basis(Quaternion((end-start).normalized(),heading.normalized()))
	_rotate(index,rotation_delta)
	return rotation_delta

func _rotate(index: int, delta: Basis) -> void:
	var pose := _rider.get_bone_global_pose(index)
	pose.basis = delta * _rider.get_bone_global_rest(index).basis
	_rider.set_bone_global_pose(index,pose)

# Tie relaxed reins to the pommel, leaving both hands free. Each curve
# follows two live frames, and each stirrup follows the corresponding boot.
func _tack() -> void:
	_cord.clear_surfaces()
	_cord.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	var head := _rig.get_bone_global_pose(8) * _head_rest
	var leather := Color("63271e")
	var brass := Color("ba9560")
	for i in 2:
		var s := 1. if i == 0 else -1.
		var bit := head * Vector3(s*.101,1.706,1.20)
		var knot := head * Vector3(s*.14,1.906,1.063)
		_band(bit,knot,.014,leather)
		_band(knot,head*Vector3(s*.125,2.055,1.01),.012,leather)
		_band(bit,head*Vector3(0,1.79,1.341),.016,leather)
		_band(bit,bit + head.basis.x*s*.035,.027,brass)
		var tie := _saddle.transform * Vector3(s*.12,.234,.34)
		var arc := Vector3(s*.173,-.152,0)
		var prev := tie
		for j in range(1,9):
			var t := float(j)/8.
			var point := tie.lerp(bit,t) + arc*4.*t*(1.-t)
			_band(prev,point,.009,Color("251c18"))
			prev = point
		var foot := to_local(_rider.to_global(_rider.get_bone_global_pose(i*5+3).origin))
		var toe := to_local(_rider.to_global(_rider.get_bone_global_pose(i*5+4).origin))
		var tread := foot.lerp(toe,.67) - Vector3.UP*.061
		var outside := tread+Vector3(s*.078,0,0)
		var buckle := outside+Vector3(0,.127,0)
		_band(outside,tread-Vector3(s*.078,0,0),.014,brass)
		_band(outside,buckle,.011,brass)
		_band(buckle,foot+Vector3(s*.062,.19,.044),.013,leather)
	_cord.surface_end()

func _band(a: Vector3, b: Vector3, width: float, color: Color) -> void:
	var axis := (b-a).normalized()
	var side := axis.cross(Vector3.UP if absf(axis.y)<.91 else Vector3.RIGHT).normalized() * width
	for offset in [side,axis.cross(side)]:
		_cord.surface_set_color(color)
		for vertex in [a+offset,a-offset,b+offset,b+offset,a-offset,b-offset]:
			_cord.surface_add_vertex(vertex)
