extends Node3D

# 渡厄 • The animated skull and breastbone carry the regalia. The floor
# warning has a unit world basis, independent of the enemy's model scale.
const SOOT := Color("101518")
const STEEL := Color("343c3d")
const ASH := Color("777870")
const BONE := Color("eae2cb")
const VERMILION := Color("b62414")
const LACQUER := Color("691508")
var costume: Node3D
var head: MeshInstance3D
var collar: MeshInstance3D
var streamers := ImmediateMesh.new()
var warning := MeshInstance3D.new()
var signal_ink := ShaderMaterial.new()
var enamel := ShaderMaterial.new()
var shadows: Array[MeshInstance3D] = []
var clock := 0.
var draft := Vector3.ZERO
var cloth_lift := 0.

func setup(skin) -> void:
	costume = skin
	skin.cloth.set_shader_parameter("wash",-.14)
	skin.sash.hide()
	enamel.shader = preload("res://shaders/boss_regalia.gdshader")
	head = _piece(_crown())
	collar = _piece(_mantle())
	_piece(streamers)
	signal_ink.shader = preload("res://shaders/boss_warning.gdshader")
	signal_ink.render_priority = -2
	warning.mesh = PlaneMesh.new()
	warning.mesh.size = Vector2.ONE
	warning.material_override = signal_ink
	warning.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(warning)
	warning.hide()
	advance(0., "", -1., false)

func _piece(mesh: Mesh) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	m.mesh = mesh
	m.material_override = enamel
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(m)
	var reflection := MeshInstance3D.new()
	reflection.mesh = mesh
	reflection.material_override = costume.mirror
	reflection.extra_cull_margin = 5.
	reflection.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	m.add_child(reflection)
	shadows.append(reflection)
	return m

func _face(mesh: ImmediateMesh, color: Color, coords: Array) -> void:
	mesh.surface_set_color(color)
	for j in range(2,coords.size()):
		mesh.surface_add_vertex(coords[0])
		mesh.surface_add_vertex(coords[j-1])
		mesh.surface_add_vertex(coords[j])

func _paint(mesh: ImmediateMesh, sign_x: float, col: Color, xy: Array, relief: float) -> void:
	var vertices := []
	for i in range(0,xy.size(),2):
		var x: float = xy[i]
		var y: float = xy[i+1]
		vertices.append(Vector3(sign_x*x,y,.228-.48*x+.31*relief))
	_face(mesh,col,vertices)

func _crown() -> ImmediateMesh:
	var mesh := ImmediateMesh.new()
	mesh.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	# Sloping brow, carved bone cheek plates, and two forked rising crescents.
	var rings := [[.127,-.053],[.18,.068],[.19,.232],[.131,.33],[.0,.407]]
	for i in 24:
		var angle := TAU*i/24.
		for row in range(1,rings.size()):
			var points := []
			for k in [0,1,3,2]:
				var u: float = angle+(k%2)*TAU/24.
				var pair: Array = rings[row-1+int(k>1)]
				points.append(Vector3(pair[0]*cos(u),pair[1],pair[0]*sin(u)*1.19-.023))
			_face(mesh,SOOT.lerp(STEEL,.30+.28*sin(angle*7.)),points)
	for s in [-1.,1.]:
		# Return the edges into the cowl, including the lower jaw in profile.
		var rim := [Vector3(0.,-.044,.228),Vector3(s*.104,.018,.178),
			Vector3(s*.159,.174,.152),Vector3(s*.12,.303,.17),Vector3(0.,.336,.228)]
		for j in range(1,rim.size()):
			var a: Vector3 = rim[j-1]
			var b: Vector3 = rim[j]
			_face(mesh,STEEL,[a,b,b*.93+Vector3.FORWARD*.13,a*.93+Vector3.FORWARD*.13])
		_paint(mesh,s,BONE,[0.,-.044,.104,.018,.159,.174,.12,.303,0.,.336],.0)
		_paint(mesh,s,ASH,[.102,.019,.159,.174,.097,.078,0.,-.044],.003)
		_paint(mesh,s,SOOT,[.016,.124,.155,.202,.121,.115,.053,.106],.007)
		_paint(mesh,s,VERMILION,[.031,.13,.124,.165,.089,.135],.010)
		_paint(mesh,s,SOOT,[.017,.157,.164,.277,.133,.208],.011)
		_paint(mesh,s,VERMILION,[.053,.093,.102,.091,.04,.013],.012)
		_paint(mesh,s,SOOT,[0.,.024,.057,.047,.018,.006,0.,-.023],.014)
		_paint(mesh,s,LACQUER,[0.,.168,.033,.23,0.,.341],.015)
		_paint(mesh,s,SOOT,[0.,.164,.03,.074,0.,.062],.019)
		_horn(mesh,s,[[.119,.239,.063,.087],[.238,.31,.012,.071],[.37,.41,-.04,.056],
			[.448,.59,-.061,.029],[.431,.775,-.016,.0]])
		_horn(mesh,s,[[.359,.393,-.038,.047],[.503,.475,-.071,.031],[.575,.601,-.107,.0]])
		_horn(mesh,s,[[.117,.222,.072,.052],[.215,.404,.083,.033],[.197,.56,.121,.0]])
	mesh.surface_end()
	return mesh

func _horn(mesh: ImmediateMesh, s: float, profile: Array) -> void:
	for j in range(1,profile.size()):
		for k in 8:
			var points := []
			for n in [0,1,3,2]:
				var p: Array = profile[j-1+int(n>1)]
				var a: float = TAU*(k+n%2)/8.
				var x: float = p[3]*cos(a)
				points.append(Vector3((p[0]+x)*s,p[1]-x*.48,p[2]+p[3]*sin(a)))
			var col := ASH if k==0 else (SOOT if k!=3 else STEEL)
			if j==1 and k==2: col = VERMILION
			_face(mesh,col,points)

func _mantle() -> ImmediateMesh:
	var mesh := ImmediateMesh.new()
	mesh.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	for s in [-1.,1.]:
		for i in 14:
			var a := -1.55+.22*i
			var outer := Vector3(s*cos(a)*.57,0.,sin(a)*.398)
			var side := Vector3(s*sin(a),.0,-cos(a))*.119
			var root := outer*.24 + Vector3.UP*.149
			var ridge := outer*.69 + Vector3.UP*(.126+.047*sin(i*2.))
			var tip := outer - Vector3.UP*(.027+.092*cos(i*5.))
			_face(mesh,SOOT,[root,ridge-side,tip,ridge+side])
			_face(mesh,STEEL,[root,ridge-side*.78,ridge,tip])
			_face(mesh,ASH,[ridge-side*.09+Vector3.UP*.009,ridge+Vector3.UP*.009,tip])
		for i in 4:
			var root := Vector3(.157*s,.073,.174-.097*i)
			var tip := Vector3(s*(.43+.058*i),.186+i*.046,.018-.119*i)
			_face(mesh,SOOT,[root,root+Vector3.UP*.148,tip])
			_face(mesh,LACQUER,[root+Vector3.UP*.141,root+Vector3.UP*.188,tip])
		_face(mesh,VERMILION,[Vector3(.23*s,.132,.201),Vector3(0.,.019,.37),Vector3(0.,-.072,.366)])
	mesh.surface_end()
	return mesh

func _anchor(bone: int) -> Transform3D:
	var frame: Transform3D = costume.joint(bone).orthonormalized()
	return Transform3D(Basis(-frame.basis.z,frame.basis.y,frame.basis.x),frame.origin)

func advance(dt: float, kind: String, progress: float, water: bool) -> void:
	clock += dt
	for node in shadows: node.visible = water
	var skull := _anchor(39)
	skull.basis *= Basis(Vector3.RIGHT,-.23)
	head.global_transform = skull
	var upper := _anchor(13)
	upper.origin = costume.joint(38).origin - upper.basis.y*.114
	collar.global_transform = upper
	var charged := clampf(progress,0.,1.)
	enamel.set_shader_parameter("flash",costume.cloth.get_shader_parameter("flash"))
	enamel.set_shader_parameter("fade",costume.cloth.get_shader_parameter("fade"))
	enamel.set_shader_parameter("charge",charged)
	_fabric(upper,dt,charged)
	warning.visible = progress>=0.
	if not warning.visible: return
	var rush := kind=="rush"
	var radius := 5. if kind=="nova" else 3.6
	var axis := global_basis.z.slide(Vector3.UP).normalized()
	var size := Vector3(2.9,1.,7.5) if rush else Vector3(radius*2.+.5,1.,radius*2.+.5)
	warning.global_transform = Transform3D(Basis(Vector3.UP.cross(axis),Vector3.UP,axis).scaled_local(size),
		Vector3(global_position.x,.033,global_position.z)+axis*(3.5 if rush else 0.))
	signal_ink.set_shader_parameter("radius",radius)
	signal_ink.set_shader_parameter("progress",charged)
	signal_ink.set_shader_parameter("clock",clock)
	signal_ink.set_shader_parameter("rush",rush)

func _fabric(upper: Transform3D, dt: float, charge: float) -> void:
	var across := upper.basis.x
	var back := -upper.basis.z
	if draft.is_zero_approx(): draft = back
	draft = draft.lerp(back,1.-exp(-dt*5.))
	var airflow := (back*.36+draft*.64).slide(Vector3.UP)
	var target := clampf(charge*.83+costume.phase*.66,.0,1.)
	cloth_lift = lerpf(cloth_lift,target,1.-exp(-dt*8.))
	var lift := cloth_lift
	streamers.clear_surfaces()
	streamers.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
	for n in 9:
		var t := (n-4)*.25
		var red := n==1 or n==7
		var wide := .063 if red else .123
		var span := 1.37+.14*cos(n*3.)
		var root := upper.origin+across*.328*t+back*(.254-.115*absf(t))
		for i in 14:
			var u := i/13.
			var phase := n*.82-u*5.04+clock*3.59
			var drift := u*(.49+lift*.87+.12*cos(phase))
			var length := span*u*(.97-.55*lift)
			var p := root+airflow*drift-Vector3.UP*length
			p += across*u*(t*(.38+lift*.28)+.124*sin(phase))
			p.y += u*.098*cos(phase*1.14)
			var col := VERMILION if red else SOOT.lerp(STEEL,.34+.31*sin(phase))
			if i==10: col = ASH if red else LACQUER
			var w := (across+back*.5*t+Vector3.UP*.38*cos(phase)).normalized()
			for s in [-1.,1.]:
				var world: Vector3 = p+w*wide*s*(1.-pow(u,5.)*.95)
				world.y = maxf(.055,world.y)
				streamers.surface_set_color(col*(.86+.14*s))
				# Duplicate strip boundaries to join the nine panels in one batch.
				var vertex := to_local(world)
				streamers.surface_add_vertex(vertex)
				if (i==0 and s<0 and n>0) or (i==13 and s>0 and n<8):
					streamers.surface_add_vertex(vertex)
	streamers.surface_end()
