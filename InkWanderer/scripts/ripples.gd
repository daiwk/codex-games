extends Node3D

## Two draw calls for the whole party. The caller owns the clock, including
## hit stop. Positions are world-space on the y=0 water surface.
const WAVE = preload("res://shaders/ripples.gdshader")
const SPRAY = preload("res://shaders/ripples_spray.gdshader")
const GRAVITY = 13.5

class Wave:
	var age := 0.0
	var life: float
	var strength: float
	var phase: float
	var frame: Transform3D

class Bead:
	var age := 0.0
	var start: Vector3
	var velocity: Vector3
	var diameter: float
	var strength: float

var _waves: Array[Wave] = []
var _beads: Array[Bead] = []
var _water: MultiMesh
var _spray: MultiMesh
var _rng := RandomNumberGenerator.new()

func _ready() -> void:
	_rng.seed = 711
	_water = _batch(WAVE, 40)
	_spray = _batch(SPRAY, 128)

func _batch(shader: Shader, capacity: int) -> MultiMesh:
	var material := ShaderMaterial.new()
	material.shader = shader
	material.render_priority = 1
	var quad := QuadMesh.new()
	quad.size = Vector2.ONE
	quad.material = material
	var batch := MultiMesh.new()
	batch.mesh = quad
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.use_custom_data = true
	batch.instance_count = capacity
	batch.visible_instance_count = 0
	var layer := MultiMeshInstance3D.new()
	layer.multimesh = batch
	layer.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(layer)
	return batch

func clear_all() -> void:
	_waves.clear()
	_beads.clear()
	_water.visible_instance_count = 0
	_spray.visible_instance_count = 0

func step_at(at: Vector3, dir: Vector3, intensity: float) -> void:
	var power := clampf(intensity, 0.1, 1.8)
	var axis := Vector3(dir.x, 0, dir.z).normalized()
	if axis.is_zero_approx():
		axis = Vector3.FORWARD
	var wave := Wave.new()
	wave.life = 0.47 + 0.38 * power
	wave.strength = power / 1.8
	wave.phase = _rng.randf()
	var diameter := 1.08 + 1.62 * power
	var side := Vector3.UP.cross(axis)
	var shape := Basis(axis * diameter * 1.07, side * diameter, Vector3.UP)
	var contact := Vector3(at.x, 0.012, at.z)
	wave.frame = Transform3D(shape, contact)
	_waves.append(wave)
	# Heel spray goes mostly behind the foot. Hard landings displace water
	# in all directions, with a few taller, slower droplets.
	for i in roundi(1.0 + 6.3 * power):
		var bead := Bead.new()
		var angle := _rng.randf_range(-1.0, 1.0) * minf(PI, 1.4 + 1.15 * power)
		var ray := -axis.rotated(Vector3.UP, angle)
		bead.start = contact + ray * _rng.randf_range(0.048, 0.128)
		var lift := _rng.randf_range(0.57, 1.0) * (1.23 + 1.44 * power)
		var drift := _rng.randf_range(0.46, 1.55) * (0.62 + 0.48 * power)
		bead.velocity = ray * drift + Vector3.UP * lift
		bead.diameter = _rng.randf_range(0.024, 0.058) * (0.65 + 0.32 * power)
		bead.strength = wave.strength
		_beads.append(bead)

func advance(dt: float) -> void:
	var count := 0
	for i in range(_waves.size() - 1, -1, -1):
		var wave := _waves[i]
		wave.age += dt
		if wave.age >= wave.life or count >= _water.instance_count:
			_waves.remove_at(i)
			continue
		_water.set_instance_transform(count, wave.frame)
		_water.set_instance_custom_data(count, Color(wave.age / wave.life, wave.strength, wave.phase, 0))
		count += 1
	_water.visible_instance_count = count
	var camera := get_viewport().get_camera_3d()
	var view := camera.global_basis if camera else Basis.IDENTITY
	count = 0
	for i in range(_beads.size() - 1, -1, -1):
		var bead := _beads[i]
		bead.age += dt
		var gravity := Vector3.DOWN * GRAVITY * bead.age
		var pos := bead.start + (bead.velocity + 0.5 * gravity) * bead.age
		if pos.y <= 0.0 or count >= _spray.instance_count:
			_beads.remove_at(i)
			continue
		var streak := (bead.velocity + gravity).slide(view.z)
		var tangent := streak.normalized() if streak.length_squared() > 0.0001 else view.x
		var side := view.z.cross(tangent)
		var length := bead.diameter + 0.025 * streak.length()
		var shape := Basis(tangent * length, side * bead.diameter, view.z)
		var opacity := (0.55 + 0.44 * bead.strength) * smoothstep(0.0, 0.053, pos.y)
		var light := Color(tangent.dot(view.y), side.dot(view.y), opacity, 0.0)
		_spray.set_instance_transform(count, Transform3D(shape, pos))
		_spray.set_instance_custom_data(count, light)
		count += 1
	_spray.visible_instance_count = count
