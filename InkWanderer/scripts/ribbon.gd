extends MeshInstance3D
# World-space palm/tip pairs. Age is measured on the combat clock so the
# mark freezes exactly with the skeleton during contact.
var strand := ImmediateMesh.new()
var paint := ShaderMaterial.new()
var samples: Array[Vector3] = []
var times: Array[float] = []
var life := .21

func setup(enemy: bool):
	top_level = true
	global_transform = Transform3D.IDENTITY
	cast_shadow = SHADOW_CASTING_SETTING_OFF
	mesh = strand
	paint.shader = preload("res://shaders/brush.gdshader")
	paint.set_shader_parameter("hostile",enemy)
	if enemy: life = .14

func reset():
	samples.clear()
	times.clear()
	strand.clear_surfaces()

func draw_tick(dt: float, active: bool, palm: Vector3, tip: Vector3, ink: int, wave: bool):
	if dt <= 0: return
	for i in times.size(): times[i] += dt
	while times.size() and times[0] >= life:
		times.pop_front()
		samples.pop_front()
		samples.pop_front()
	if active:
		paint.set_shader_parameter("ink",ink*.25)
		paint.set_shader_parameter("wave",wave)
		var end := palm.lerp(tip,1.13 if wave else 1.055)
		if times.size() and (times[-1] > .045 or end.distance_to(samples[-1]) > 1.48):
			reset()
		times.append(0.)
		samples.append(palm.lerp(tip,.24 if wave else .38))
		samples.append(end)
	strand.clear_surfaces()
	if times.size()<2: return
	strand.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP,paint)
	# Interpolate through, never ahead of, real sub-frame contacts.
	for j in range(times.size()-1):
		for sub in 3:
			var t := sub/3.
			var age := lerpf(times[j],times[j+1],t)/life
			for k in 2:
				var idx := 2*j+k
				var p := samples[idx].cubic_interpolate(samples[idx+2],samples[maxi(idx-2,k)],samples[mini(idx+4,samples.size()-2+k)],t)
				strand.surface_set_uv(Vector2(age,k))
				strand.surface_add_vertex(p)
	for k in 2:
		strand.surface_set_uv(Vector2(times[-1]/life,k))
		strand.surface_add_vertex(samples[-2+k])
	strand.surface_end()
