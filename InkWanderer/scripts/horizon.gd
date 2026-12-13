extends Node3D

# Original painted reliefs, arranged in depth. Each one has its own lens-
# corrected image on the lake. Paper grain is shared with the water surface.
const INK := preload("res://shaders/horizon.gdshader")
const RIDGES := [
	preload("res://assets/horizon/ridge0.png"),
	preload("res://assets/horizon/ridge1.png"),
	preload("res://assets/horizon/ridge2.png"),
	preload("res://assets/horizon/ridge3.png"),
]
const DEPTH := [25.,18.5,14.,10.45]
const STRENGTH := [.21,.38,.72,.97]
var grain: ImageTexture
var clock := 0.
var washes: Array[ShaderMaterial] = []

func _ready() -> void:
	var noise := FastNoiseLite.new()
	noise.frequency = .067
	noise.fractal_octaves = 4
	noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	var grain_image := noise.get_seamless_image(256,256)
	grain_image.generate_mipmaps()
	grain = ImageTexture.create_from_image(grain_image)
	for i in RIDGES.size():
		_build(i,false)
		_build(i,true)
	_flight()

func _build(layer: int, mirror: bool) -> void:
	var surface := ShaderMaterial.new()
	surface.shader = INK
	surface.render_priority = -24 + layer*2 + int(not mirror)
	surface.set_shader_parameter("grain",grain)
	surface.set_shader_parameter("portrait",RIDGES[layer])
	surface.set_shader_parameter("tint",STRENGTH[layer])
	surface.set_shader_parameter("depth",DEPTH[layer])
	surface.set_shader_parameter("mirror",mirror)
	var horizon := MeshInstance3D.new()
	if mirror:
		var reflection := PlaneMesh.new()
		reflection.size = Vector2(64.,DEPTH[layer]-6.7)
		horizon.mesh = reflection
		horizon.position = Vector3(0.,.005,-(6.7+DEPTH[layer])*.5)
	else:
		var panel := QuadMesh.new()
		panel.size = Vector2(64.,10.)
		horizon.mesh = panel
		horizon.position = Vector3(0.,5.,-DEPTH[layer])
	horizon.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	horizon.material_override = surface
	add_child(horizon)
	washes.append(surface)

func _flight() -> void:
	# A few geese passing through the gap between the island and the ridge.
	var birds := MeshInstance3D.new()
	var mesh := ImmediateMesh.new()
	mesh.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	for bird in [Vector3(-.3,.08,.68),Vector3(.32,.3,.83),Vector3(1.,.49,1.),Vector3(.02,.71,.72),Vector3(-.7,.82,.49)]:
		mesh.surface_set_uv(Vector2(bird.x,bird.y))
		mesh.surface_set_uv2(Vector2(bird.z,0.))
		for sign_x in [-1.,1.]:
			var root := Vector3(0.,-.018,0.)
			var ankle := Vector3(.105*sign_x,.047,.026)
			var tip := Vector3(.226*sign_x,.068,-.012)
			var elbow := Vector3(.114*sign_x,.005,-.036)
			var tail := Vector3(0.,-.056,-.041)
			for p in [root,ankle,elbow,elbow,ankle,tip,root,elbow,tail]:
				mesh.surface_add_vertex(p)
	mesh.surface_end()
	birds.mesh = mesh
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://shaders/horizon_flight.gdshader")
	mat.render_priority = -20
	birds.material_override = mat
	birds.custom_aabb = AABB(Vector3(-10.,1.,-14.),Vector3(20.,3.,3.))
	birds.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(birds)
	washes.append(mat)

func _process(dt: float) -> void:
	clock += dt
	for mat in washes:
		mat.set_shader_parameter("clock",clock)
