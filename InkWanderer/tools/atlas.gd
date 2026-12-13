extends SceneTree

# Offline capture for the Canvas client. Run after --import with a graphics
# device: godot --disable-vsync --path . -s tools/atlas.gd [-- hero boss ...]
const Fighter = preload("res://scripts/fighter.gd")
const Duel = preload("res://scripts/duel.gd")
const CELL := Vector2i(248,240)
const ANCHOR := Vector2(124,200)
const PPM := 44.
const OVERSAMPLE := 3
const OUT := "res://minitool/art/"
const FACING := Vector3(.943,0,.333)
const TRACE_FILE := "res://minitool/traces.js"
const PREFIX := "window.inkTrace = "
var view := SubViewport.new()
var camera := Camera3D.new()
var traces := {}
var failed := false

func _initialize():
	call_deferred("run")

func run():
	if DisplayServer.get_name() == "headless":
		push_error("A rendering device is required to capture the 3D actors.")
		quit(1)
		return
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUT))
	view.size = CELL*OVERSAMPLE
	view.transparent_bg = true
	view.own_world_3d = true
	view.render_target_update_mode = SubViewport.UPDATE_DISABLED
	root.add_child(view)
	view.add_child(camera)
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = CELL.y/PPM
	camera.rotation_degrees = Vector3(-25,0,0)
	camera.current = true
	var only := OS.get_cmdline_user_args()
	if not only.is_empty() and FileAccess.file_exists(TRACE_FILE):
		var script := FileAccess.get_file_as_string(TRACE_FILE).strip_edges()
		traces = JSON.parse_string(script.trim_prefix(PREFIX).trim_suffix(";"))
	for actor in ["hero","boss","enemy","horse"]:
		if only.is_empty() or actor in only:
			await capture(actor)
	if not failed:
		var file := FileAccess.open(TRACE_FILE,FileAccess.WRITE)
		file.store_line(PREFIX+JSON.stringify(traces)+";")
		file.close()
	quit(int(failed))

func performer(actor: String) -> Node3D:
	var a = Duel.new() if actor=="boss" else Fighter.new()
	view.add_child(a)
	if actor=="boss":
		a.enter(Vector3.ZERO,FACING,100.)
	else:
		a.setup(1 if actor=="enemy" else 0, Vector3.ZERO,FACING,100.)
	a.skin.water(false)
	a.skin.splash = false
	a.skin.trail.hide()
	if actor=="horse": a.saddle(true)
	for mesh in a.find_children("*","MeshInstance3D",true,false):
		if mesh.material_override == a.skin.shadow: mesh.hide()
	return a

func advance(a, seconds: float):
	while seconds > .000001:
		var dt := minf(seconds,1./120.)
		a.advance(dt)
		a.animate(dt,1)
		if a is Duel: a.regalia.advance(dt,"",-1.,false)
		seconds -= dt

func motion(a, row: int) -> float:
	advance(a,.29)
	match row:
		0:
			return a.skin.ap.get_animation("Idle").length
		1:
			a.velocity = FACING * (7.4 if a.skin.riding else 4.5)
			advance(a,.29 if a.skin.riding else .16)
			if a.skin.riding:
				var gait: AnimationPlayer = a.skin.steed._ap
				return gait.get_animation("Gallop").length/gait.speed_scale
			return a.skin.ap.get_animation("DuelMocapRun").length/a.skin.ap.speed_scale
		2,3,4,5:
			var kind: int = [0,1,6,5][row-2]
			a.cut(kind,FACING*3.6,1)
		6:
			a.evade(FACING if a.skin.riding else -FACING)
		7:
			a.begin("hurt",.4,"GuardBreak",.074)
	return a.duration

func capture(actor: String):
	var atlas := Image.create_empty(CELL.x*8,CELL.y*8,false,Image.FORMAT_RGBA8)
	var extent := Rect2i()
	traces[actor] = []
	for row in 8:
		var a = performer(actor)
		var duration := motion(a,row)
		for col in 8:
			advance(a,duration/8.*(.5 if col==0 else 1.))
			# The Canvas renderer replays these bone-driven endpoints.
			var line := []
			for point in [a.skin.hand,a.skin.tip]:
				var off: Vector3 = point-a.position
				line.append(roundi(off.dot(camera.basis.x)*PPM))
				line.append(-roundi(off.dot(camera.basis.y)*PPM))
			traces[actor].append(line)
			# Follow the actor root. Real displacement happens in Canvas.
			camera.position = a.position + camera.basis.z*12.
			camera.position += camera.basis.y*((ANCHOR.y-CELL.y*.5)/PPM)
			camera.position -= camera.basis.x*((ANCHOR.x-CELL.x*.5)/PPM)
			view.render_target_update_mode = SubViewport.UPDATE_ONCE
			await RenderingServer.frame_post_draw
			var frame := view.get_texture().get_image()
			frame.convert(Image.FORMAT_RGBA8)
			frame.fix_alpha_edges()
			frame.resize(CELL.x,CELL.y,Image.INTERPOLATE_LANCZOS)
			var bounds := frame.get_used_rect()
			if bounds.size.x==0 or bounds.position.x<1 or bounds.position.y<1 or bounds.end.x>=CELL.x or bounds.end.y>=CELL.y:
				push_error("Clipped or empty: %s [%d,%d] %s" % [actor,row,col,bounds])
				failed = true
			extent = bounds if not extent.has_area() else extent.merge(bounds)
			atlas.blit_rect(frame,Rect2i(Vector2i.ZERO,CELL),Vector2i(col,row)*CELL)
		a.free()
	if failed: return
	var err := atlas.save_webp(OUT+actor+".webp",true,.88)
	if err != OK:
		push_error("Could not save %s: %s" % [actor,error_string(err)])
		failed = true
	print(actor," bounds ",extent)
