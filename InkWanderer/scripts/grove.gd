extends Node3D

# Draw the whole grove in a handful of batches. Each stroke has its own
# pigment load and flex, including the brush silhouette projected on the floor.
const BRUSH := preload("res://shaders/grove.gdshader")
const WASH := preload("res://shaders/grove_wash.gdshader")
const SUN := Vector3(.88, -1., .91)

class Batch:
	var points := PackedVector3Array()
	var ink := PackedColorArray()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var elements := PackedInt32Array()

	func point(p: Vector3, c: Color, u:=0., v:=0.5, param:=Vector2.ZERO) -> void:
		points.push_back(p)
		ink.push_back(c)
		uv.push_back(Vector2(u,v))
		uv2.push_back(param)

	func quad(a: int, b: int, c: int, d: int) -> void:
		elements.append_array(PackedInt32Array([a,b,c,c,d,a]))

	func build() -> ArrayMesh:
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = points
		a[Mesh.ARRAY_COLOR] = ink
		a[Mesh.ARRAY_TEX_UV] = uv
		a[Mesh.ARRAY_TEX_UV2] = uv2
		a[Mesh.ARRAY_INDEX] = elements
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,a)
		return mesh

var rng := RandomNumberGenerator.new()
var brush := Batch.new()
var shadow := Batch.new()
var drift := Batch.new()
var materials: Array[ShaderMaterial] = []
var clock := 0.
var grain: ImageTexture
var detailed := true

# Only break the ink on strokes that lie between a fighter and the lens.
func protect(feet: Array) -> void:
	var figures := PackedVector3Array()
	for i in 4:
		figures.append(feet[i]+Vector3.UP if i < feet.size() else Vector3(0.,-100.,0.))
	materials[0].set_shader_parameter("figures",figures)

func _ready() -> void:
	rng.seed = 78122
	var noise := FastNoiseLite.new()
	noise.frequency = .067
	noise.fractal_octaves = 4
	noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	var grain_image := noise.get_seamless_image(256,256)
	grain_image.generate_mipmaps()
	grain = ImageTexture.create_from_image(grain_image)
	for group in [
		[-7.6,2.1,4], [7.6,3.6,4], [-8.1,-1.2,4], [7.25,-2.4,3],
		[-5.4,-5.9,5], [5.8,-5.5,4], [2.75,-8.5,3], [-2.4,-9.3,2],
	]:
		_cluster(group[0],group[1],group[2])
	for p in [Vector3(-5.98,0.,-3.47), Vector3(7.,0.,1.3), Vector3(4.45,0.,-5.83)]:
		_rockery(p)
	detailed = false
	for i in 38:
		var arc := _r(-2.12,2.12)
		var foot := Vector3(sin(arc),0,-cos(arc))*_r(10.,16.)
		_culm(foot, _r(.04,.132))
	_litter()
	_rain()
	_waterline()
	_finish(brush, BRUSH, "墨竹")
	_finish(shadow, WASH, "竹影")
	_finish(drift, BRUSH, "风过", true)
	brush = null
	shadow = null
	drift = null

func _finish(batch: Batch, shader: Shader, title: String, flying:=false) -> void:
	var mat := ShaderMaterial.new()
	mat.shader = shader
	mat.set_shader_parameter("grain",grain)
	if flying:
		mat.set_shader_parameter("airborne",true)
	var node := MeshInstance3D.new()
	node.name = title
	node.mesh = batch.build()
	node.material_override = mat
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if flying:
		node.custom_aabb = AABB(Vector3(-14.,-1.,-11.),Vector3(28.,10.,20.))
	add_child(node)
	materials.append(mat)

func _process(dt: float) -> void:
	clock += dt
	for material in materials:
		material.set_shader_parameter("clock",clock)

func _r(lo: float, hi: float) -> float:
	return rng.randf_range(lo,hi)

func _cluster(x: float, z: float, count: int) -> void:
	var center := Vector3(x,0,z)
	_bleed(center,2.9,1.3,.14)
	for i in count:
		var foot := center + Vector3(_r(-.96,.96),0.,_r(-.84,.84))
		if foot.length()<6.84:
			foot = foot.normalized()*6.84
		_culm(foot, _r(.098,.155) if i==0 else _r(.041,.111))
		_bleed(foot,.79,.45,.39)
		_grass(foot)

func _bleed(p: Vector3, w: float, h: float, strength: float) -> void:
	var c := Color(strength,_r(.1,.8),0.,1.)
	p.y = .006
	var k := shadow.points.size()
	shadow.point(p+Vector3(-w,0,-h),c,0.,0.)
	shadow.point(p+Vector3(w,0,-h),c,1.,0.)
	shadow.point(p+Vector3(w,0,h),c,1.,1.)
	shadow.point(p+Vector3(-w,0,h),c,0.,1.)
	shadow.quad(k,k+1,k+2,k+3)

# Dilute washes and dots of moss bind the dry marks to the paper.
func _waterline() -> void:
	for root in [Vector3(-6.2,0.,-3.88), Vector3(7.,0.,1.2), Vector3(5.58,0.,-5.26), Vector3(-7.,0.,1.79)]:
		for i in 50:
			var p: Vector3 = root+Vector3(_r(-1.7,1.7),0.,_r(-1.1,1.1))
			if p.length() < 6.0:
				continue
			var radius := _r(.016,.096)
			_bleed(p,radius*2.,radius,_r(.41,.94))
			if i % 8 == 0:
				_bleed(p,radius*13.,radius*5.,.31)
	for i in 22:
		var a := _r(-1.73,1.79)
		var p := Vector3(sin(a),0.,-cos(a))*_r(11.,16.8)
		_bleed(p,_r(2.,5.6),_r(1.96,3.62),_r(.022,.047))

func _cast(p: Vector3) -> Vector3:
	return p+SUN*p.y+Vector3.UP*.009

func _stroke(batch: Batch, a: Vector3, b: Vector3, width: Vector3, c: Color, end_scale:=.42) -> void:
	var k := batch.points.size()
	batch.point(a-width,c)
	batch.point(a+width,c)
	batch.point(b+width*end_scale,c,1.)
	batch.point(b-width*end_scale,c,1.)
	batch.quad(k,k+1,k+2,k+3)

func _culm(foot: Vector3, radius: float) -> void:
	var p := foot
	var tilt := Vector3(_r(-.20,.20),1.,_r(-.12,.12))
	if foot.z>0:
		tilt.x = signf(foot.x)*_r(-.04,.22)
	var load := _r(.41,.92) if detailed else _r(.37,.73)
	var hue := _r(.04,.46)
	var h := _r(.58,.93)
	while p.y < (8. if detailed else 5.5):
		var q := p + tilt*h
		var r := radius*(1.-p.y*.042)
		_joint(p,q,r,load,hue)
		if detailed and foot.x < 3.0:
			_cast_cane(p,q,r,.113)
			_cast_cane(p,q,r*1.66,.047)
		if p.y>1.2 and rng.randf()<(.42 if detailed else .22):
			_spray(p,r,load,hue)
		tilt.x += _r(-.05,.05)
		p = q
		h *= _r(.98,1.056)

func _cast_cane(p: Vector3, q: Vector3, radius: float, strength: float) -> void:
	var k := shadow.points.size()
	var width := Vector3(-.72,0,.70)*radius
	for end in [p,q]:
		var color := Color(strength*(1.-smoothstep(3.5,7.8,end.y)),.14,0.,0.)
		shadow.point(_cast(end)-width,color)
		shadow.point(_cast(end)+width,color)
	shadow.quad(k,k+1,k+3,k+2)

func _joint(p: Vector3, q: Vector3, r: float, load: float, hue: float) -> void:
	var sides := 7 if detailed else 4
	var k := brush.points.size()
	for i in sides+1:
		var f := float(i)/float(sides)
		var a := f*TAU
		var offset := Vector3(cos(a),0,sin(a))*r
		var pigment := load * (.84-.23*cos(a))
		var c := Color(pigment,hue,0.,1.)
		brush.point(p+offset, c, f,0.)
		brush.point(q+offset*.946, c, f,1.)
		if i>0:
			var n := k+i*2
			brush.quad(n-2,n-1,n+1,n)
	if detailed:
		var rim := p + Vector3.BACK*r*1.12
		var dex := Vector3.RIGHT*r
		var up := Vector3.UP*r
		var black := Color(minf(1.,load+.19),.04,0.,0.)
		_stroke(brush,rim-dex*1.18,rim+dex*1.28+up*.078,up*.14,black,.54)
		_stroke(brush,rim-dex*1.24+up*.36,rim-dex*.71,up*.073,black,1.62)
		_stroke(brush,rim+dex*.78,rim+dex*1.53+up*_r(.33,.86),dex*.12,black,.24)

func _spray(start: Vector3, r: float, ink: float, tint: float) -> void:
	var side := 1. if rng.randf()>.5 else -1.
	if start.z>1.:
		side = signf(start.x)
	var direction := Vector3(side*_r(.45,.91),_r(.18,.56),_r(-.68,.68))
	var p := start
	var joints := 3 if detailed else 2
	for j in joints:
		var q := p + direction*_r(.62,.96)
		var v := (q-p).cross(Vector3(0,1.,2.)).normalized()*r*.16
		_stroke(brush,p,q,v,Color(ink+.08,tint,.2,0.),.58)
		if detailed and start.x<3.:
			_stroke(shadow,_cast(p),_cast(q),Vector3(-v.z,0,v.x)*2.,Color(.14,.2,.2,0.))
		for n in (2 if detailed else 1):
			var sprig := Vector3(side*_r(.16,.44),_r(-.25,.39),_r(-.38,.38))
			var joint := q + sprig
			_stroke(brush,q,joint,v*.54,Color(ink+.07,tint,.32,0.))
			if detailed and start.x<3. and start.y<6.5:
				_stroke(shadow,_cast(q),_cast(joint),Vector3(-v.z,0,v.x),Color(.11,.22,.32,0.))
			_fan(joint,side,ink,tint)
		p = q
		direction.y -= _r(.16,.34)

func _fan(p: Vector3, side: float, ink: float, tint: float) -> void:
	var count := rng.randi_range(4,7)
	var phi := _r(-1.37,-.04)
	var scale := _r(.34,.70)
	for i in count:
		var angle := phi+_r(-.9,1.0)
		var axis := Vector3(side*cos(angle),sin(angle),_r(-.94,.94)).normalized()
		var width := axis.cross(Vector3(0.,1.,1.8)).normalized()
		var delta := axis * scale * _r(.54,1.24)
		var c := Color(ink*_r(.72,1.28),tint+.09,_r(.48,.84),0.)
		var bend := Vector3.UP*scale*_r(.028,.18)
		var w := width*scale*_r(.043,.094)
		_leaf(brush,p,delta,w,bend,c)
		if detailed and p.x < 2. and p.y<6.5 and _cast(p).length()<9.:
			_leaf(shadow,_cast(p),delta+SUN*delta.y,Vector3(-delta.z-delta.y,0.,delta.x+delta.y).normalized()*w.length(),Vector3.RIGHT*bend.y,Color(.105,.22,c.b,0.))

func _leaf(batch: Batch, base: Vector3, axis: Vector3, width: Vector3, bow: Vector3, c: Color, param:=Vector2.ZERO) -> void:
	var k := batch.points.size()
	var root := c
	root.b = minf(c.b,.32) if base.y>.5 else 0.
	batch.point(base,root,0.,.5,param)
	var mid := base+axis*.34+bow
	batch.point(mid-width,c,.34,.0,param)
	batch.point(mid+width,c,.34,1.,param)
	var tip := base+axis
	if detailed or batch==drift:
		var back := base+axis*.137+bow*.54
		var front := base+axis*.68+bow*.79
		batch.point(back-width*.59,root,.137,.0,param)
		batch.point(back+width*.59,root,.137,1.,param)
		batch.point(front-width*.66,c,.68,.0,param)
		batch.point(front+width*.66,c,.68,1.,param)
		batch.point(tip,c,1.,.5,param)
		batch.elements.append_array(PackedInt32Array([k,k+3,k+4,k+5,k+6,k+7]))
		batch.quad(k+3,k+4,k+2,k+1)
		batch.quad(k+1,k+2,k+6,k+5)
	else:
		batch.point(tip,c,1.,.5,param)
		batch.elements.append_array(PackedInt32Array([k,k+1,k+2,k+1,k+2,k+3]))

func _grass(p: Vector3) -> void:
	for i in rng.randi_range(9,18):
		var axis := Vector3(_r(-.47,.47),_r(.12,.46),_r(-.4,.42))
		var width := axis.cross(Vector3(0,1.,1.4)).normalized()*_r(.015,.046)
		var base := p+Vector3(_r(-.34,.34),.009,_r(-.19,.19))
		_leaf(brush,base,axis,width,Vector3.UP*_r(.02,.21),Color(_r(.42,.98),.42,.22,0.))

func _rockery(p: Vector3) -> void:
	_bleed(p,2.5,1.2,.31)
	for i in 14:
		var foot := p+Vector3(_r(-1.22,1.22),0.,_r(-.38,.38))
		if foot.length()<6.8:
			foot = foot.normalized()*6.8
		var size := _r(.46,.89) if i<3 else _r(.041,.38)
		_boulder(foot,size)
		_bleed(foot,size*1.9,size*1.3,.36)
		if i<4:
			_grass(foot+Vector3.BACK*.35)

func _boulder(p: Vector3, size: float) -> void:
	var span := Vector3(size,size*_r(.47,1.35),size*.62)
	var k := brush.points.size()
	var slope := _r(-.41,.41)
	for i in 8:
		var angle := TAU*float(i)/7.
		var edge := Vector3(cos(angle),0.,sin(angle))*span
		var c := Color(_r(.49,.81)-cos(angle)*.16,.12,0.,.74)
		brush.point(p+edge, c)
		c.r *= .79
		brush.point(p+edge*.79+Vector3(slope*.4,_r(.48,.83),0.)*span, c)
		c.r *= .66
		brush.point(p+edge*.44+Vector3(slope,.96+.12*sin(angle),0.)*span, c)
		if i>0:
			var n := k+i*3
			brush.quad(n-3,n-2,n+1,n)
			brush.quad(n-2,n-1,n+2,n+1)
			brush.elements.append_array(PackedInt32Array([k+2,n-1,n+2]))

func _litter() -> void:
	for i in 74:
		var angle := _r(0.,TAU)
		var p := Vector3(sin(angle),0.,cos(angle))*_r(2.23,8.2)
		for j in rng.randi_range(1,4):
			var d := Vector3(_r(-.33,.33),0.,_r(-.22,.22))
			var normal := d.cross(Vector3.UP).normalized()
			var base := p+Vector3(_r(-.43,.43),.017,_r(-.36,.36))
			_leaf(brush,base,d,normal*_r(.012,.038),normal*.018,Color(_r(.21,.63),_r(.18,.8),0.,0.))

func _rain() -> void:
	for i in 107:
		var size := _r(.11,.34)
		var width := Vector3.UP*size*_r(.067,.114)
		var seed_pair := Vector2(rng.randf(),rng.randf())
		var c := Color(_r(.36,.82),_r(.24,.94),0.,0.)
		_leaf(drift,Vector3.LEFT*.5*size,Vector3.RIGHT*size,width,width*.7,c,seed_pair)
