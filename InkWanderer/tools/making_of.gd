extends SceneTree
## Film the real combat controller, alternating between final shading and
## projected post-IK joints. Run with --fixed-fps 60 --quit-after 480
## --resolution 1080x1350 --write-movie rig.avi -s res://tools/making_of.gd.
const Fighter = preload("res://scripts/fighter.gd")
const FRAMES := 480
const FPS := 60.
const PAPER := Color("f5f3eb")
var traveller: Fighter
var lens := Camera3D.new()
var frame := 0
var rig := Drawing.new()
var areas: Array[Rect2] = []
var centres: Array[Vector2] = []
var coverage: Array[float] = []

class Drawing extends Node2D:
	var body
	var camera: Camera3D
	var visibility := 0.
	const SOOT := Color("192326")
	const JADE := Color("147966")
	const VERMILION := Color("bf3420")
	const LIGHT := Color("faf8ef")
	# Spine, shoulders, elbows, wrists, pelvis, knees, feet, toes.
	const LINK := [[0,11],[11,12],[12,13],[13,38],[38,39],
		[13,15],[15,16],[16,17],[13,42],[42,43],[43,44],
		[0,1],[1,2],[2,3],[3,4],[0,6],[6,7],[7,8],[8,9]]
	func project(b: int) -> Vector2:
		return camera.unproject_position(body.joint(b).origin)

	func _draw() -> void:
		if visibility <= 0.: return
		var width := get_viewport_rect().size.x/1080.
		var points := {}
		for pair in LINK:
			for b in pair:
				if not points.has(b): points[b]=project(b)
		for j in LINK.size():
			var a: Vector2 = points[LINK[j][0]]
			var b: Vector2 = points[LINK[j][1]]
			var direction := b-a
			var side := direction.orthogonal().normalized()
			var right := j in [8,9,10,15,16,17,18]
			var ink := JADE if right else SOOT
			draw_line(a,b,LIGHT,width*8.,true)
			var centre := a.lerp(b,.24)
			draw_colored_polygon(PackedVector2Array([a, centre+side*width*5., b, centre-side*width*5.]),ink)
			draw_line(a,b,ink,width*3.,true)
		for b in points:
			var p: Vector2 = points[b]
			var r := 6.7 if b in [0,39,2,7,16,43] else 4.1
			draw_circle(p,(r+2.4)*width,LIGHT,true,-1.,true)
			draw_circle(p,r*width,VERMILION,true,-1.,true)
			if b in [0,2,7,16,43]:
				draw_arc(p,14.*width,0,TAU,40,Color(VERMILION,.83),width*1.75,true)
		# Highlight stance feet only while the solved toe contacts the floor.
		for b in [4,9]:
			var sole: Vector3 = body.joint(b).origin
			var opacity := 1.-smoothstep(.027,.12,sole.y)
			if opacity>0.:
				var ring := PackedVector2Array()
				for i in 49:
					var angle := TAU*i/48.
					ring.append(camera.unproject_position(Vector3(sole.x+.12*cos(angle),.014,sole.z+.12*sin(angle))))
				draw_polyline(ring,Color(JADE,.82*opacity),2.4*width,true)

func _initialize() -> void:
	_stage.call_deferred()

func _actor() -> Fighter:
	var actor := Fighter.new()
	root.add_child(actor)
	actor.setup(0,Vector3.ZERO,Vector3.BACK,100.)
	return actor

func _pose(a: Fighter, i: int) -> void:
	if i == 48: a.cut(5,a.position+Vector3(.0,.0,2.87),3)
	if i == 192: a.cut(6,a.position+Vector3(.34,.0,3.27),4)
	if i == 373: a.cut(0,a.position+Vector3(.32,.0,2.18),4)
	var dt := (1./3. if a.state=="cut" else .52)/FPS
	a.advance(dt)
	a.animate(dt,4)

func _basis(i: int) -> Basis:
	var t := i/FPS
	var az := -.38-.69*sin(t*.412+.15)
	var el := .216+.095*cos(t*.81)
	return Basis(Vector3.UP,az)*Basis(Vector3.RIGHT,-el)

func _extent(a: Fighter, i: int) -> Rect2:
	var view := _basis(i).transposed()
	var center := view*a.skin.joint(0).origin
	var bounds := Rect2(Vector2(center.x,center.y),Vector2.ZERO)
	var points: Array[Vector3] = [a.skin.tip, a.skin.weapon.to_global(Vector3(0.,-.72,0.))]
	for index in [0,1,2,3,4,6,7,8,9,13,15,16,17,38,39,42,43,44]:
		points.append(a.skin.joint(index).origin)
	for node in [a.skin.hat,a.skin.sash]:
		var box: AABB = node.mesh.get_aabb()
		for j in 8: points.append(node.to_global(box.get_endpoint(j)))
	for world in points:
		var p := view*world
		bounds = bounds.expand(Vector2(p.x,p.y))
	return bounds.grow(.116)

func _frame_subject() -> void:
	# A rehearsal computes framing from every posed joint and both ends of
	# the moving prop. Smooth over neighbouring frames before recording.
	var actor := _actor()
	for i in FRAMES:
		_pose(actor,i)
		areas.append(_extent(actor,i))
	actor.free()
	for i in FRAMES:
		var mean := Vector2.ZERO
		for j in range(-23,24):
			mean += areas[clampi(i+j,0,FRAMES-1)].get_center()
		centres.append(mean/47.)
	var aspect := root.get_visible_rect().size.aspect()
	for i in FRAMES:
		var size := 3.14
		for j in range(-45,46):
			var k := clampi(i+j,0,FRAMES-1)
			var edge := areas[k].size + (areas[k].get_center()-centres[k]).abs()*2.
			var fit := maxf(edge.x/aspect,edge.y)*1.12
			size = maxf(size,fit-.00107*j*j)
		coverage.append(size)

func _stage() -> void:
	var environment := Environment.new()
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = PAPER
	root.world_3d.environment = environment
	root.add_child(lens)
	lens.projection = Camera3D.PROJECTION_ORTHOGONAL
	lens.current = true
	_frame_subject()
	traveller = _actor()
	# Replace only the lake reflection shader, reusing the animated meshes
	# as a subtle projected ink wash on the blank paper.
	var cast := Shader.new()
	cast.code = """
shader_type spatial;
render_mode unshaded, cull_back, depth_draw_never;
varying float height;
void vertex(){
	vec3 p = (MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
	height=max(0.,p.y);
	p.xz += vec2(.38,-.54)*height;
	p.y=.004;
	VERTEX=(inverse(MODEL_MATRIX)*vec4(p,1.)).xyz;
}
void fragment(){
	ALBEDO=vec3(.20,.26,.25);
	ALPHA=.12-.088*smoothstep(.03,1.79,height);
}
"""
	traveller.skin.mirror.shader = cast
	traveller.skin.water(true)
	var screen := CanvasLayer.new()
	root.add_child(screen)
	var fiber := ColorRect.new()
	var mat := ShaderMaterial.new()
	var shader := Shader.new()
	shader.code = """
shader_type canvas_item;
uniform sampler2D rice:repeat_enable, filter_linear;
uniform sampler2D scene:hint_screen_texture,filter_linear;
uniform float veil;
void fragment(){
	vec2 uv=SCREEN_UV;
	vec3 grain=texture(rice,uv/SCREEN_PIXEL_SIZE/512.).rgb-.5;
	vec3 c=texture(scene,uv+SCREEN_PIXEL_SIZE*(grain.rg*.88+grain.b*.47)).rgb;
	c=mix(c,vec3(.956,.949,.91),veil*.57);
	c+=dot(grain,vec3(.051,.031,.055));
	c-=smoothstep(.31,.79,distance(vec2(.5),uv))*.042;
	COLOR=vec4(c,1.);
}
"""
	mat.shader = shader
	mat.set_shader_parameter("rice",preload("res://assets/rice.png"))
	fiber.material = mat
	fiber.name = "Paper"
	screen.add_child(fiber)
	fiber.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	rig.camera = lens
	rig.body = traveller.skin
	screen.add_child(rig)
	_frame(0)

func _frame(i: int) -> void:
	_pose(traveller,i)
	var t := i/FPS
	var lines := smoothstep(1.,1.58,t)*(1.-smoothstep(6.,7.26,t))
	rig.visibility = lines
	rig.modulate.a = lines
	rig.get_parent().get_node("Paper").material.set_shader_parameter("veil",lines)
	lens.global_basis = _basis(i)
	lens.global_position = lens.global_basis*Vector3(centres[i].x,centres[i].y,10.)
	lens.size = coverage[i]
	rig.queue_redraw()

func _process(_delta: float) -> bool:
	if traveller and frame<FRAMES-1:
		frame += 1
		_frame(frame)
	return false
