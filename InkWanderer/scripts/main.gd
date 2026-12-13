extends Node3D
const Fighter = preload("res://scripts/fighter.gd")
const Duel = preload("res://scripts/duel.gd")
const Grove = preload("res://scripts/grove.gd")
const Sound = preload("res://scripts/sound.gd")
const Splashes = preload("res://scripts/splashes.gd")
const HUD = preload("res://scripts/hud.gd")
const Demo = preload("res://scripts/demo.gd")
const BUFFS = [
	["藏锋","连斩伤害提高 25%"],["听雨","每次击倒回复 12 点气血"],["凌波","闪避冷却缩短 25%"],
	["回澜","回风冷却缩短 25%"],["叠翠","气血上限提高 30 点，补足气血"],["沉香","墨色消退速度降低 40%"]]
var grove := Grove.new()
var mountains := preload("res://scripts/horizon.gd").new()
var ripples := preload("res://scripts/ripples.gd").new()
var water := true
var floor_mesh := MeshInstance3D.new()
var lake := ShaderMaterial.new()
var land := ShaderMaterial.new()
var audio := Sound.new()
var splashes := Splashes.new()
var camera := Camera3D.new()
var paper := ShaderMaterial.new()
var hud := HUD.new()
var demo := Demo.new()
var party: Array[Fighter] = []
var player: Fighter
var boss: Duel
var challenge := false
var dash_cd := 0.
var leap_cd := 0.
var mount_cd := 0.
var touch := false
var stick := Vector2.ZERO
var stick_id := -1
var strike_id := -1
var stick_origin := Vector2.ZERO
var mode := "ready"
var autoplay := false
var report := false
var paused := false
var hud_off := false
var seed_rng := RandomNumberGenerator.new()
var round_id := 1
var buffs := [0,0,0,0,0,0]
var choices := [0,1,2]
var combo := 0
var chain := 0.
var ink := 0.
var level := 0
var cooling := 0.
var skill_cd := 0.
var evade_cd := 0.
var stop := 0.
var shake := 0.
var pulse := 0.
var dolly := 0.
var bruise := 0.
var clock := 0.
var realtime := 0.
var resolution := 0.
var aggression := 0.
var request := ""
var buffer := 0.
var center := Vector3.ZERO
var range_m := 15.
var yaw := .1
var sightline := 0.
var side := 1.
var events := [0,0,0,0,0,0,0]
var min_gap := 100.
var ink_mask := 0

func _ready():
	var args := OS.get_cmdline_user_args()
	touch = DisplayServer.is_touchscreen_available() or "--touch" in args
	challenge = "--boss" in args
	autoplay = "--demo" in args
	report = "--audit" in args
	seed_rng.seed = 1751 if autoplay else randi()
	water = not "--grove" in args
	add_child(mountains)
	add_child(ripples)
	add_child(grove)
	add_child(audio)
	add_child(splashes)
	var plane := PlaneMesh.new()
	plane.size = Vector2(180,180)
	floor_mesh.mesh = plane
	land.shader = preload("res://shaders/wash.gdshader")
	lake.shader = preload("res://shaders/lake.gdshader")
	lake.set_shader_parameter("grain",mountains.grain)
	land.set_shader_parameter("grain",grove.grain)
	change_landscape()
	add_child(floor_mesh)
	camera.fov = 32
	add_child(camera)
	camera.current = true
	var screen := CanvasLayer.new()
	var rice := ColorRect.new()
	paper.shader = preload("res://shaders/paper.gdshader")
	paper.set_shader_parameter("fiber",preload("res://assets/rice.png"))
	rice.material = paper
	rice.mouse_filter = Control.MOUSE_FILTER_IGNORE
	screen.add_child(rice)
	rice.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(screen)
	hud.game = self
	hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	screen.add_child(hud)
	hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	restart()

func change_landscape():
	grove.visible = not water
	grove.set_process(not water)
	mountains.visible = water
	mountains.set_process(water)
	ripples.visible = water
	floor_mesh.material_override = lake if water else land
	RenderingServer.set_default_clear_color(Color("eeede7") if water else Color("f4f1e7"))
	for a in party: a.skin.water(water)

func restart(fresh := true):
	if fresh:
		round_id = 2 if challenge else 1
		buffs.fill(0)
	var max_health: float = 100.+30.*buffs[4]
	var hp := max_health if fresh else minf(max_health,player.hp+18.)
	var remount := not fresh and player.skin.riding
	boss = null
	for a in party: a.queue_free()
	party.clear()
	splashes.clear_all()
	ripples.clear_all()
	var spawn := [Vector3(-1.22,0,1.48),Vector3(2.05,0,.26),Vector3(-3.37,0,-1.61),Vector3(.51,0,-3.15)]
	var rotation_angle := 0. if round_id==1 else seed_rng.randf_range(-PI,PI)
	if round_id%2==0:
		spawn = [Vector3(-2.36,0,1.57),Vector3(2.29,0,-1.54)]
		rotation_angle *= .2
		boss = Duel.new()
	for i in spawn.size():
		var a := boss as Fighter if boss and i==1 else Fighter.new()
		add_child(a)
		party.append(a)
		var p: Vector3 = spawn[i].rotated(Vector3.UP,rotation_angle)
		var health := max_health if i==0 else (165.+7.*i)*(1.+.16*(round_id-1))
		if a==boss: boss.enter(p,player.position,680.*(1.+.155*(round_id-2)))
		else: a.setup(i,p,Vector3(1.8,0,-.42) if i==0 else player.position,health)
		a.skin.water(water)
		if i==0:
			player = a
			a.hp = hp
			if remount: a.saddle(true)
		elif not boss: a.wait = [.0,.28,1.33,2.11][i]
	clock = 0.
	realtime = 0.
	combo = 0
	chain = 0.
	ink = 0.
	level = 0
	cooling = 0.
	skill_cd = 0.
	evade_cd = 0.
	dash_cd = 0.
	leap_cd = 0.
	mount_cd = 0.
	reset_touch()
	aggression = .25
	shake = 0.
	pulse = 0.
	dolly = 0.
	bruise = 0.
	stop = 0.
	resolution = 0.
	request = ""
	buffer = 0.
	paused = false
	mode = "ready" if fresh else "battle"
	look(0.,true)
	hud.visible = not autoplay and not hud_off
	hud.queue_redraw()

func reset_touch():
	stick = Vector2.ZERO
	stick_id = -1
	strike_id = -1

func touch_event(e):
	touch = true
	if e is InputEventScreenDrag:
		if e.index==stick_id: stick = ((e.position-stick_origin)/hud.pad_size()).limit_length()
		return
	if not e.pressed:
		if e.index==stick_id:
			stick_id = -1
			stick = Vector2.ZERO
		if e.index==strike_id: strike_id = -1
		return
	if mode=="reward":
		choose(hud.pick(e.position))
		return
	if mode=="lost":
		restart()
		return
	var button := hud.action_at(e.position)
	if paused or button=="pause":
		paused = not paused
		reset_touch()
		hud.queue_redraw()
	elif button=="boss":
		challenge = not challenge
		restart()
	elif button!="":
		if button=="strike": strike_id = e.index
		queue_action(button)
	elif e.position.x<hud.size.x*.55:
		stick_id = e.index
		stick_origin = e.position

func _unhandled_input(e):
	if autoplay: return
	if e is InputEventScreenTouch or e is InputEventScreenDrag:
		touch_event(e)
		return
	var key: int = 0
	if e is InputEventKey and e.pressed and not e.echo: key = e.keycode
	if key == KEY_B:
		water = not water
		change_landscape()
		hud.queue_redraw()
		return
	if key == KEY_T and (mode in ["ready","lost"] or paused):
		challenge = not challenge
		restart()
		return
	if key == KEY_R:
		restart()
		return
	if key in [KEY_P,KEY_ESCAPE] and mode in ["battle","ready"]:
		paused = not paused
		hud.visible = paused or not hud_off
		hud.queue_redraw()
		return
	if key == KEY_H:
		hud_off = not hud_off
		hud.visible = not hud_off or paused or mode in ["lost","reward"]
	if key == KEY_M:
		AudioServer.set_bus_mute(0,not AudioServer.is_bus_mute(0))
	if paused: return
	var click: int = e.button_index if e is InputEventMouseButton and e.pressed else 0
	if mode == "reward":
		if key in [KEY_1,KEY_2,KEY_3]: choose(key-KEY_1)
		elif click==1: choose(hud.pick(e.position))
		return
	if mode == "lost":
		if key in [KEY_ENTER,KEY_SPACE] or click==1: restart()
		return
	if key==KEY_J or click==1: queue_action("strike")
	if key in [KEY_K,KEY_SPACE] or click==2: queue_action("evade")
	if key in [KEY_L,KEY_E]: queue_action("skill")
	if key==KEY_Q: queue_action("lunge")
	if key==KEY_F: queue_action("flight")
	if key==KEY_V: queue_action("mount")

func choose(i: int):
	if i<0 or i>=3: return
	var choice: int = choices[i]
	buffs[choice] += 1
	if choice==4: player.hp = 100.+buffs[4]*30.
	round_id += 1
	audio.play("select")
	restart(false)

func queue_action(action: String):
	request = action
	buffer = .32

func controls() -> Vector3:
	var x := int(Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT))-int(Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT))
	var z := int(Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN))-int(Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP))
	if stick.length()>.12: return Vector3(stick.x,0,stick.y).rotated(Vector3.UP,yaw)
	return Vector3(x,0,z).normalized().rotated(Vector3.UP,yaw)

func nearest(heading := Vector3.ZERO) -> Fighter:
	var target: Fighter
	var score := 100.
	for a in party:
		if a.id==0 or a.hp<=0.: continue
		var delta := a.position-player.position
		var cost := delta.length()-.82*heading.dot(delta.normalized())
		if cost<score:
			score = cost
			target = a
	return target

func command(move: Vector3, dt: float):
	if player.hp<=0.: return
	var target := nearest(move)
	var free := player.state=="free"
	var slash := player.state=="cut"
	var u := player.progress()
	var done: bool = slash and u > [.64,.83,.72,.91,1.,.78,.82][player.index]
	if request=="mount" and mount_cd<=0. and (free or done):
		player.state = "free"
		player.saddle(not player.skin.riding)
		player.immunity = .28
		mount_cd = 1.45
		splashes.bloom(player.position,level)
		if water: ripples.step_at(player.position,player.dir,1.54)
		audio.play("evade")
		request = ""
	elif request=="evade" and evade_cd<=0. and (free or (slash and (u<.27 or done))):
		var direction := move
		if direction.is_zero_approx(): direction = -player.global_basis.z
		player.evade(direction)
		if water: ripples.step_at(player.position,direction,1.1)
		events[4] += 1
		evade_cd = .76*pow(.75,buffs[2])
		splashes.stamp(player.position,direction,level)
		audio.play("evade")
		request = ""
	elif (free or done) and request in ["skill","strike","lunge","flight"]:
		if chain<=0.: combo = 0
		var kind: int = {"strike":combo,"skill":3,"lunge":5,"flight":6}[request]
		var cd: float = [0.,0.,0.,skill_cd,0.,dash_cd,leap_cd][kind]
		if cd<=0.:
			var far := 8.2 if player.skin.riding else 6.65
			var aim := move.normalized() if not move.is_zero_approx() else player.global_basis.z
			var to := player.position+aim*(far if kind>=5 else 2.33)
			if target and player.position.distance_to(target.position)<(far if kind>=5 else 3.84):
				to = target.position
			player.cut(kind,to,level)
			if kind<=3: events[kind] += 1
			if kind>=3:
				if kind==3: skill_cd = 5.7*pow(.75,buffs[3])
				if kind==5: dash_cd = 2.45
				if kind==6: leap_cd = 4.17
				audio.play("skill" if kind==3 else "evade")
				combo = 0
			else: combo = (combo+1)%3
			chain = player.duration+.36
			request = ""
	if player.state=="free":
		var gaze := move
		if move==Vector3.ZERO and target: gaze = player.position.direction_to(target.position)
		player.walk(move*(8.85 if player.skin.riding else 5.12),gaze,dt)

func hunt(a: Fighter, dt: float):
	if a.hp<=0. or player.hp<=0. or a.state!="free": return
	var to := player.position-a.position
	var gap := to.length()
	var aim := to.normalized()
	var angle := absf(angle_difference(a.rotation.y,atan2(aim.x,aim.z)))
	if gap<=2.37 and a.wait<=0. and aggression<=0. and angle<.4:
		a.cut(4,player.position,1)
		aggression = maxf(.57,.96-.035*round_id)
		return
	var eager := a.wait<=.26 and aggression<.53
	var keep := 1.94 if eager else 2.62+.33*a.id
	var heading := aim
	var vel := Vector3.ZERO
	if gap>keep+.19:
		var side := 0. if eager else sin(clock*1.35+2.3*a.id)*.48
		heading = aim.rotated(Vector3.UP,side)
		vel = heading*clampf((gap-keep)*4.1,1.18,3.09+.16*a.id)
	elif gap<keep-.49 and not eager:
		vel = -aim*.92
	a.walk(vel,heading,dt)

func separate():
	for _pass in 3:
		for i in party.size()-1:
			var a := party[i]
			if a.hp<=0.: continue
			for j in range(i+1,party.size()):
				var b := party[j]
				if b.hp<=0.: continue
				var delta := a.position-b.position
				var gap := delta.length()
				var width := 1.17 if i==0 else 1.28
				if boss: width += .23
				if a.skin.riding: width += (.28+.44*absf(delta.normalized().dot(a.global_basis.z)))*smoothstep(0.,.83,a.skin.steed.emerge)
				if gap<width:
					var axis := delta.normalized() if gap>.001 else Vector3.RIGHT
					var weight := .19 if a.state=="evade" else .5
					if boss and boss.state in ["tell","cut"]: weight = 1.
					a.position = (a.position+axis*(width-gap)*weight).limit_length(6.18)
					b.position = (b.position-axis*(width-gap)*(1.-weight)).limit_length(6.18)
					# A rush ends at the bank instead of dragging a blocked hero
					# around the perimeter faster than the charge itself.
					if boss and boss.state=="cut" and boss.pattern=="rush" and a.position.distance_to(b.position)<width-.005:
						boss.thrust = Vector3.ZERO
						b.position = (a.position-axis*width).limit_length(6.18)
					# Slide around the rim while keeping the painted origin fixed.
					if weight==1. and a.position.distance_to(b.position)<width-.005 and b.position.length()>4.:
						var r := b.position.length()
						var c := clampf((r*r+6.18*6.18-width*width)/(2.*6.18*r),-1.,1.)
						var sign_y := 1. if b.position.cross(delta).y>=0. else -1.
						a.position = b.position.normalized().rotated(Vector3.UP,sign_y*acos(c))*6.18
				if _pass==2: min_gap = minf(min_gap,a.position.distance_to(b.position))

func impact(a: Fighter, b: Fighter, hit: Vector3):
	var hurt := b.id==0
	var big := a.index in [2,3,5,6] or a==boss
	var damage: float = [16.,21.,29.,38.,13.,32.,43.][a.index]
	if a==boss: damage = 24. if a.index==6 else 18.
	if a.skin.riding: damage *= 1.32 if a.index==5 else 1.08
	if hurt: damage *= 1.+.085*(round_id-1)
	else: damage *= (1.+.07*level)*(1. if a.index>=3 else 1.+buffs[0]*.25)
	var dir := a.position.direction_to(b.position)
	a.struck.append(b.id)
	b.wound(damage,dir,big)
	if hurt:
		events[6] += 1
		ink = maxf(0.,ink-1.35)
		bruise = 1.
	else:
		events[5] += 1
		ink = minf(4.,ink+1.)
		cooling = 2.2
		if b.hp<=0.:
			player.hp = minf(player.max_hp,player.hp+buffs[1]*12.)
			audio.play("death")
	level = mini(4,int(ink))
	ink_mask |= 1<<level
	splashes.impact(hit,dir,level,big or b.hp<=0.,hurt)
	audio.play("hurt" if hurt else ("heavy" if big else "hit"),(hit.x-center.x)*.19)
	stop = maxf(stop,.063 if big else .038)
	shake = maxf(shake,.82 if big else .48)
	pulse = maxf(pulse,.96 if big else .46)
	if report: print("hit %.3f  %d -> %d  move %d  hp %.1f  ink %d"%[realtime,a.id,b.id,a.index,b.hp,level])

func resolve(a: Fighter):
	if a.skin.riding:
		for hoof in a.skin.steed.contacts:
			if water: ripples.step_at(hoof,a.dir,.72)
			audio.play("step")
	if water:
		if a.step_length>0.:
			var l := a.skin.joint(4).origin
			var r := a.skin.joint(9).origin
			ripples.step_at(l if l.y<r.y else r,a.dir,.72 if a.id==0 else .41)
		if a.landing>0.: ripples.step_at(a.position,a.dir,a.landing)
	if a.state=="evade" and not a.drawn and a.progress()>.52:
		a.drawn = true
		splashes.stamp(a.position,a.thrust.normalized(),level)
	if a.state!="cut": return
	if a.live_edge() and not a.played:
		a.played = true
		if a.index!=3 or a==boss:
			audio.play("heavy" if a==boss else ("enemy" if a.id else "cut%d"%(a.index%3+1)),(a.position.x-center.x)*.23)
		if a.index==5:
			splashes.stamp(a.position,a.dir,level)
			if water: ripples.step_at(a.position,a.dir,1.11)
	if a.index==6 and a.progress()>.52 and not a.drawn:
		a.drawn = true
		splashes.bloom(a.position,4 if a==boss else level)
		if water: ripples.step_at(a.position,a.dir,2.)
		shake = maxf(shake,.64)
	if a.index==3 and a.progress()>.2 and not a.drawn:
		a.drawn = true
		splashes.bloom(a.position,level)
	for b in party:
		if (b.id==0)==(a.id==0): continue
		var hit := a.contact(b)
		if hit!=Vector3.ZERO: impact(a,b,hit)

func finish(dt: float):
	if player.hp>0. and nearest()!=null: return
	resolution += dt
	if resolution<1.36: return
	if player.hp<=0.:
		mode = "lost"
		audio.play("lose")
	else:
		mode = "reward"
		audio.play("win")
		var pool := [0,1,2,3,4,5]
		for i in 3: choices[i] = pool.pop_at(seed_rng.randi_range(0,pool.size()-1))
	hud.visible = not autoplay

func _physics_process(dt):
	if paused: return
	realtime += dt
	if autoplay and realtime>=14.82 and realtime-dt<14.82: audio.stop_all()
	var motion: Vector3 = demo.input(self) if autoplay else controls()
	if not autoplay and (strike_id!=-1 or Input.is_key_pressed(KEY_J) or Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT)) and request=="":
		queue_action("strike")
	if mode=="ready" and (motion.length()>.1 or request!=""):
		mode = "battle"
		clock = 0.
	stop = maxf(0.,stop-dt)
	if stop<=0. and mode=="battle":
		clock += dt
		chain -= dt
		evade_cd = maxf(evade_cd-dt,0.)
		skill_cd = maxf(skill_cd-dt,0.)
		dash_cd = maxf(dash_cd-dt,0.)
		leap_cd = maxf(leap_cd-dt,0.)
		mount_cd = maxf(mount_cd-dt,0.)
		aggression -= dt
		cooling -= dt
		if cooling<=0.: ink = maxf(0.,ink-dt*.97*pow(.6,buffs[5]))
		level = mini(4,int(ink))
		ink_mask |= 1<<level
		if resolution==0.:
			command(motion,dt)
			if boss: boss.pursue(player,audio)
			else:
				for i in range(1,party.size()): hunt(party[i],dt)
		buffer -= dt
		if buffer<=0.: request = ""
		for a in party: a.advance(dt)
		separate()
		for a in party: a.animate(dt,level)
		if player.step_length>0.: audio.play("step")
		for a in party: resolve(a)
		finish(dt)
	elif mode=="ready":
		for a in party:
			a.skin.advance_motion(dt)
			a.skin.pose(dt,0,false,false,0.,0.,0.)
	if boss and mode in ["ready","battle"]:
		boss.regalia.advance(dt if stop<=0. else 0.,boss.pattern,boss.tell,water)
	splashes.advance(dt if stop<=0. else 0.)
	if water:
		ripples.advance(dt if stop<=0. else 0.)
		lake.set_shader_parameter("clock",realtime)
	look(dt)
	hud.queue_redraw()
	if report and Engine.get_physics_frames()%60==0:
		print("time %.2f %s %s hp %.1f pos %s events %s tones %d gap %.3f fps %d"%[realtime,mode,player.state,player.hp,player.position,events,ink_mask,min_gap,Engine.get_frames_per_second()])

func look(dt: float, snap := false):
	var active := mode=="battle"
	var target := player.position*.62
	var others := Vector3.ZERO
	var n := 0
	var span := 0.
	for a in party:
		if a.id==0 or a.hp<=0.: continue
		others += a.position
		n += 1
		span = maxf(span,a.position.distance_to(player.position))
	if n: target += others*.38/n
	else: target = player.position
	target = target.limit_length(4.45)+Vector3.UP*.79
	var zoom := clampf(10.58+span*.71,11.5,17.4)
	if player.state=="cut" and player.index==3: zoom += 1.42
	dolly = lerpf(dolly,pulse,1.-exp(-16.*dt))
	if not active and mode=="ready":
		target = Vector3(0.,.83,-.25)
		zoom = 15.34
	if player.skin.riding or boss:
		zoom += 1.68
		target.y += .35
	var factor := 1. if snap else 1.-exp(-dt*4.3)
	center = center.lerp(target,factor)
	range_m = lerpf(range_m,zoom,factor*.73)
	# Open a side view when one silhouette is about to eclipse the other.
	# Lock the chosen shoulder until the two fighters separate on screen.
	var base_angle := .125*sin(realtime*.53+.6)+center.x*.044
	var offset_goal := 0.
	if boss and active and boss.hp>0.:
		var line := player.position.direction_to(boss.position).rotated(Vector3.UP,-base_angle)
		if absf(line.x)>.69 or absf(sightline)<.04:
			side = -1. if line.z*line.x>0. else 1.
		offset_goal = side*.62*(1.-smoothstep(.14,.68,absf(line.x)))
	sightline = lerpf(sightline,offset_goal,factor*.92)
	if snap: sightline = 0.
	yaw = lerpf(yaw,clampf(base_angle+sightline,-.58,.58),factor*(.93 if boss else .48))
	var pitch := deg_to_rad((18.7 if water else 27.3)+2.6*sin(realtime*.66)+2.*dolly+absf(sightline)*12.)
	var ratio := get_viewport().get_visible_rect().size.aspect()
	var offset := Vector3(0,sin(pitch),cos(pitch)).rotated(Vector3.UP,yaw)
	var vibration := Vector3(sin(realtime*103.),cos(realtime*92.),0.)*.093*shake*shake
	var at := center+vibration
	camera.position = at+offset*(range_m-.81*dolly)*maxf(1.,1.58/ratio)
	camera.look_at(at)
	shake = maxf(0.,shake-dt*5.6)
	pulse = maxf(0.,pulse-dt*3.53)
	bruise = maxf(0.,bruise-dt*2.45)
	paper.set_shader_parameter("bruise",bruise)
	paper.set_shader_parameter("veil",.58 if not autoplay and (mode=="reward" or mode=="lost") else 0.)
	if not water: grove.protect(party.map(func(a):return a.position))
