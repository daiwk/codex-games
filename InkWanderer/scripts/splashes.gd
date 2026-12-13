extends Node3D

## Ink is painted in world space. A single simulation clock controls all layers,
## including the falling pigment and the marks it leaves upon hitting the paper.
enum { BLOT, CIRCLE, FAN, DROP }
const STROKES = [
	preload("res://assets/splash/blot.png"),
	preload("res://assets/splash/circle.png"),
	preload("res://assets/splash/spray.png"),
]
const PAPER = preload("res://shaders/splash.gdshader")
const FLYING = preload("res://shaders/splash_drop.gdshader")
const CAPACITY = [112, 4, 50, 210]
const INK = Color("101618")
const JADE = Color("267364")
const RED = Color("c1301d")
const LIGHT = Color("fffde9")
const GRAVITY = 18.0

class Mark:
	var kind: int
	var age: float = 0.0
	var life: float
	var pos: Vector3
	var velocity: Vector3
	var axis: Vector3
	var size: Vector2
	var tint: Color
	var airborne: bool
	var leave_trace: bool

var _pool: Array[MultiMesh] = []
var _visible := PackedInt32Array([0, 0, 0, 0])
var _marks: Array[Mark] = []
var _rng := RandomNumberGenerator.new()

func _ready() -> void:
	_rng.seed = 517
	for i in CAPACITY.size():
		var layer := MultiMeshInstance3D.new()
		var pool := MultiMesh.new()
		var paint := ShaderMaterial.new()
		paint.shader = FLYING if i == DROP else PAPER
		if i != DROP:
			paint.set_shader_parameter("strokes", STROKES[i])
		paint.render_priority = [-4, -5, 3, 4][i]
		var quad := QuadMesh.new()
		quad.size = Vector2.ONE
		quad.material = paint
		pool.mesh = quad
		pool.transform_format = MultiMesh.TRANSFORM_3D
		pool.use_colors = true
		pool.use_custom_data = true
		pool.instance_count = CAPACITY[i]
		pool.visible_instance_count = 0
		layer.multimesh = pool
		layer.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(layer)
		_pool.append(pool)

func clear_all() -> void:
	_marks.clear()
	for pool in _pool:
		pool.visible_instance_count = 0

func _range(a: float, b: float) -> float:
	return _rng.randf_range(a,b)

func _tone(level: int) -> float:
	return [0.44, 0.57, 0.72, 0.86, 1.0][clampi(level, 0, 4)]

func _brush(at: Vector3, along: Vector3, kind: int, size: Vector2, color: Color, life: float) -> Mark:
	var m := Mark.new()
	m.pos = at
	m.axis = along
	m.kind = kind
	m.size = size
	m.tint = color
	m.life = life
	_marks.append(m)
	return m

func _ground(at: Vector3) -> Vector3:
	return Vector3(at.x, 0.016, at.z)

func _direction(dir: Vector3) -> Vector3:
	var flat := Vector3(dir.x, 0, dir.z)
	return flat.normalized() if flat.length_squared() > 0.0001 else Vector3.RIGHT

func stamp(at: Vector3, dir: Vector3, level: int) -> void:
	var axis := _direction(dir).rotated(Vector3.UP, _range(-0.16, 0.16))
	var size := _range(0.84, 1.25)
	_brush(_ground(at), axis, FAN, Vector2(size, 0.53), Color(INK, 0.54 * _tone(level)), 3.7)

func _toss(at: Vector3, speed: Vector3, color: Color, radius: float, trace: bool, delay := 0.0) -> void:
	var m := _brush(at, speed, DROP, Vector2.ONE * radius, color, 1.05)
	m.age = -delay
	m.airborne = true
	m.leave_trace = trace
	m.velocity = speed

func bloom(at: Vector3, level: int) -> void:
	var axis := Vector3.RIGHT.rotated(Vector3.UP, _range(-PI, PI))
	var tone := _tone(level)
	var center := _ground(at)
	_brush(center, axis, CIRCLE, Vector2.ONE * 9.0, Color(INK, 0.59 + 0.4*tone), 5.8)
	# Launch dry flecks from the leading edge as the circular stroke is drawn.
	for i in 57:
		var t := _range(0, 1)
		var radial := axis.rotated(Vector3.UP, PI - TAU * t)
		var speed := radial.cross(Vector3.UP) * _range(0.8, 3.3) + Vector3.UP * _range(1.75, 5.7)
		var spot := center + radial * _range(2.92, 3.62)
		var color := Color(JADE if i%6 == 0 else INK, 0.58 + 0.4*tone)
		_toss(spot, speed, color, _range(0.021, 0.094), i%5 == 0, 0.37*t)

func impact(at: Vector3, dir: Vector3, level: int, big: bool, hurt: bool = false) -> void:
	var tone := _tone(level)
	var scale_factor := (1.27 if big else 0.91) * (0.74 + 0.26*tone)
	var axis := _direction(dir)
	var accent := RED if hurt else JADE
	var pigment := Color(INK, 0.46 + 0.53*tone)
	var cut := _brush(_ground(at)+axis*0.33, axis, BLOT, Vector2(1.96, 1.26)*scale_factor, Color(INK, 0.55*tone), 6.0)
	cut.age = -0.06
	# Short fans of broken bristles, stretched along the impact vector.
	for i in 3:
		var direction: Vector3 = axis + Vector3.UP * _range(-0.46, 0.71)
		if i == 1:
			direction = -axis * 0.71 + Vector3.UP*0.7
		var length: float = [2.33, 1.08, 1.7][i] * scale_factor
		var color := Color(accent, 0.87) if i == 2 else pigment
		var stroke := _brush(at, direction, FAN, Vector2(length, length*_range(0.22, 0.45)), color, _range(0.16, 0.28))
		stroke.airborne = true
	# A few cutting highlights, with the brightest point at blade contact.
	for i in 3:
		var direction: Vector3 = axis + Vector3.UP * [0.52, -1.3, 0.05][i]
		var flash := _brush(at, direction, DROP, [Vector2(2.9, 0.15), Vector2(1.6,0.12), Vector2(0.54,0.74)][i] * scale_factor, LIGHT, 0.097)
		flash.airborne = true
	for i in (33 if big else 19):
		var ray := axis.rotated(Vector3.UP, _range(-1.48,1.48))
		var speed := ray * _range(1.4, 4.87) * scale_factor + Vector3.UP * _range(-2.0, 4.28)
		var radius := _range(0.019,0.082) * scale_factor
		_toss(at, speed, accent if i%5 == 0 else pigment, radius, i%4 == 0)

func _draw_mark(m: Mark, pos: Vector3, view: Basis) -> void:
	var pool := _pool[m.kind]
	var index := _visible[m.kind]
	var t := m.age / m.life
	var tint := m.tint
	var size := m.size
	var normal := Vector3.UP
	var axis := m.axis
	var data := Color(0, 0, 0, 0)
	if m.airborne:
		normal = view.z
		if not m.velocity.is_zero_approx():
			axis = m.velocity - Vector3.UP * GRAVITY * m.age
			size.x *= 1.0 + maxf(0.0, axis.length() - 1.2) * 0.54
			size *= 1.0 - t * 0.41
		elif m.kind == DROP:
			data.r = 1.0
			pos += normal * 0.33
			tint.a *= 1.0 - smoothstep(0.15, 1.0, t)
			size.y *= 1.0 - t * 0.72
		else:
			data.r = minf(1.1, 0.38 + t * 2.7)
			tint.a *= 1.0 - smoothstep(0.21, 1.0, t)
			size *= 0.78 + 0.42 * t
		axis = axis.slide(normal).normalized()
		if axis.is_zero_approx():
			axis = view.x
		if m.kind == FAN:
			pos += axis * size.x * 0.34
	else:
		data.r = minf(1.1, m.age / (0.37 if m.kind == CIRCLE else 0.081) + 0.02)
		data.g = smoothstep(0.0, 0.82, m.age)
		data.b = smoothstep(0.07, 0.42, t)
		tint.a *= 1.0 - smoothstep(0.14, 1.0, t)
		if m.kind == CIRCLE:
			tint.a *= 1.0 - 0.54 * smoothstep(0.45, 1.67, m.age)
	var frame := Basis(axis * size.x, normal.cross(axis) * size.y, normal)
	pool.set_instance_transform(index, Transform3D(frame, pos))
	pool.set_instance_color(index, tint)
	pool.set_instance_custom_data(index, data)
	_visible[m.kind] = index + 1

func advance(dt: float) -> void:
	var camera := get_viewport().get_camera_3d()
	var view := camera.global_basis if camera else Basis.IDENTITY
	_visible.fill(0)
	# Prefer fresh marks when several area hits land in quick succession.
	for i in range(_marks.size()-1, -1, -1):
		var m := _marks[i]
		m.age += dt
		if m.age >= m.life or _visible[m.kind] >= CAPACITY[m.kind]:
			_marks.remove_at(i)
			continue
		if m.age < 0:
			continue
		var pos := m.pos
		if not m.velocity.is_zero_approx():
			pos += m.velocity * m.age - Vector3.UP * (0.5 * GRAVITY * m.age * m.age)
			if pos.y <= 0.01:
				if m.leave_trace:
					_brush(_ground(pos), _direction(m.velocity), BLOT, Vector2(6.0, 4.8)*m.size, Color(m.tint, m.tint.a*0.71), 4.6)
				_marks.remove_at(i)
				continue
		_draw_mark(m, pos, view)
	for i in _pool.size():
		_pool[i].visible_instance_count = _visible[i]
