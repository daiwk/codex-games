extends Control
const BRUSH := preload("res://assets/script.ttf")
const SERIF := preload("res://assets/serif.otf")
const BLACK := Color("16201f")
const JADE := Color("216454")
const SEAL := Color("ab3221")
const WHITE := Color("faf7ed")
const TONES = ["清","淡","重","浓","焦"]
var game
var cards: Array[Rect2] = []

func text(s: String, x: float, y: float, fs := 22, col := BLACK, script := false, center := false, halo := 0):
	var face: Font = BRUSH if script else SERIF
	if center: x -= face.get_string_size(s,HORIZONTAL_ALIGNMENT_LEFT,-1,fs).x*.5
	if halo: draw_string_outline(face,Vector2(x,y),s,HORIZONTAL_ALIGNMENT_LEFT,-1,fs,halo,Color(WHITE,.73))
	draw_string(face,Vector2(x,y),s,HORIZONTAL_ALIGNMENT_LEFT,-1,fs,col)

func seal(s: String, p: Vector2, w := 36.):
	draw_set_transform(p,-.053)
	draw_rect(Rect2(-w*.5,-w*.5,w,w),SEAL)
	draw_rect(Rect2(-w*.5+2,-w*.5+2,w-4,w-4),Color(WHITE,.84),false,1.2)
	text(s,0,w*.27,int(w*.8),WHITE,true,true)
	draw_set_transform(Vector2.ZERO)

func stroke(x: float, y: float, w: float, h: float, tint: Color):
	var vertices := PackedVector2Array()
	for i in 17:
		var u := i/16.
		vertices.append(Vector2(x+w*u,y+h*(sin(i*43.)*.078-.47+pow(u,7.)*.34)))
	for i in range(16,-1,-1):
		var u := i/16.
		vertices.append(Vector2(x+w*u,y+h*(cos(i*11.)*.074+.48-pow(u,7.)*.38)))
	draw_colored_polygon(vertices,tint)
	draw_line(Vector2(x-2,y+h*.65),Vector2(x+w+8,y+h*.27),Color(tint,.6),1.2,true)

func haze(p: Vector2, span: Vector2):
	draw_set_transform(p,0.,span)
	for i in 18: draw_circle(Vector2.ZERO,1.-i*.044,Color(WHITE,.102))
	draw_set_transform(Vector2.ZERO)

func pick(p: Vector2) -> int:
	for i in cards.size():
		if cards[i].has_point(p): return i
	return -1

func pad_size() -> float:
	return clampf(size.y*.114,100.,size.x*.095)

func pads() -> Dictionary:
	var k := pad_size()
	var r := size.x-k*1.28
	var y := size.y-k*1.37
	return {
		"strike":[Vector2(r,y),"斩",.88], "evade":[Vector2(r-1.77*k,y+.08*k),"闪",.69],
		"skill":[Vector2(r-.03*k,y-1.73*k),"风",.61], "flight":[Vector2(r-1.45*k,y-1.52*k),"落",.63],
		"lunge":[Vector2(r-2.82*k,y-1.12*k),"突",.61], "mount":[Vector2(k*1.3,size.y-k*4.2),"步" if game.player.skin.riding else "骑",.61],
		"pause":[Vector2(size.x-.93*k,k*.87),"歇",.48],
	}

func action_at(p: Vector2) -> String:
	if game.mode=="ready" and p.distance_to(Vector2(size.x*.5,132.))<153.: return "boss"
	var controls := pads()
	for key in controls:
		var data: Array = controls[key]
		if p.distance_to(data[0])<pad_size()*(float(data[2])+.07): return key
	return ""

func draw_touch():
	var k := pad_size()
	var c := game.stick_origin as Vector2 if game.stick_id!=-1 else Vector2(k*1.9,size.y-k*1.89)
	draw_circle(c,k*1.26,Color(WHITE,.43))
	draw_arc(c,k*1.26,0.,TAU,64,Color(BLACK,.52),3.,true)
	draw_circle(c+game.stick*k,k*.51,Color(BLACK,.65))
	var controls := pads()
	var cds := {"skill":game.skill_cd, "evade":game.evade_cd, "mount":game.mount_cd, "lunge":game.dash_cd, "flight":game.leap_cd}
	for key in controls:
		var data: Array = controls[key]
		var loc: Vector2 = data[0]
		var radius: float = k*data[2]
		var cd: float = cds.get(key,0.)
		var color := SEAL if key=="strike" else (JADE if key=="evade" else BLACK)
		draw_circle(loc,radius,Color(color,.79 if cd<=0. else .36))
		draw_arc(loc,radius-6.,.1,TAU-.08,48,Color(WHITE,.74),2.,true)
		if cd>0.: text("%.1f"%cd,loc.x,loc.y+.22*radius,int(radius*.63),WHITE,false,true)
		else: text(data[1],loc.x,loc.y+.35*radius,int(radius*1.04),WHITE,true,true)

func boss_bar(x: float):
	var b = game.boss
	var w := minf(558.,size.x*.35)
	haze(Vector2(x,69),Vector2(w*.92,138))
	text("墨魇 · 渡厄" + ("    狂澜" if b.furious else ""),x,53,37,SEAL if b.furious else BLACK,true,true,2)
	stroke(x-w*.5,78,w,13,Color(BLACK,.32))
	if b.hp>0.: stroke(x-w*.5,78,w*b.hp/b.max_hp,13,SEAL)
	if b.tell>=0.: text(b.SIGNS[b.pattern],x,139,44,SEAL,true,true,4)
	elif b.state=="free" and b.exposed>0.: text("破绽",x,130,30,JADE,false,true,4)

func _draw():
	if not game or not game.player: return
	var x := size.x*.5
	var y := size.y*.5
	match game.mode:
		"ready":
			haze(Vector2(139,226),Vector2(239,365))
			for i in 3: text("墨行记"[i],127+[-3,5,0][i],163+i*98,122,BLACK,true,true)
			seal("隐",Vector2(202,339),41.)
			var subtitle := "两仪渡口" if game.water else "竹海试锋"
			for i in 4: text(subtitle[i],201,107+i*28,20,JADE,false,true)
			if game.touch:
				haze(Vector2(x,132),Vector2(335,123))
				text("挑战渡厄" if not game.challenge else "返回初阵",x,145,45,SEAL,true,true,4)
				draw_touch()
			else:
				haze(Vector2(x,size.y-80),Vector2(814,145))
				text("WASD   移动     J   连斩     空格   闪避     Q   破浪     E   回风     F   飞瀑     V   上马",x,size.y-87,25,BLACK,false,true,3)
				var start := "迎战渡厄     ·     T   返回初阵" if game.challenge else "移动或出招入阵     ·     T   直面渡厄"
				text(start+"     ·     B   换景     P   暂停",x,size.y-40,22,JADE,false,true,3)
		"battle":
			haze(Vector2(162,58),Vector2(362,150))
			seal(TONES[game.level],Vector2(69,68),57.)
			var ratio: float = game.player.hp/game.player.max_hp
			stroke(116,56,226,13,Color(BLACK,.28))
			if ratio>.0: stroke(116,56,ratio*226,13,SEAL)
			for i in 5:
				stroke(116+45*i,84,36.,8,Color(BLACK,.27+.18*i) if i<=game.level else Color(BLACK,.09))
			var alive := 0
			for a in game.party:
				if a.id==0 or a.hp<=0.: continue
				alive+=1
				if a.show_bar>0. and not game.boss:
					var p: Vector2 = game.camera.unproject_position(a.position+Vector3.UP*2.15)
					stroke(p.x-37,p.y,74.,5.,Color(WHITE,minf(1.,a.show_bar*3.)))
					stroke(p.x-37,p.y,74.*a.hp/a.max_hp,5.,Color(SEAL,minf(1.,a.show_bar*3.)))
			if game.boss: boss_bar(x)
			if game.touch:
				draw_touch()
			else:
				haze(Vector2(size.x-126,58),Vector2(230,103))
				text("第 %02d 阵    ·    余 %d 人"%[game.round_id,alive],size.x-145,69,23,BLACK,false,true,3)
				haze(Vector2(size.x-405,size.y-51),Vector2(613,126))
				var riding: bool = game.player.skin.riding
				for i in 5:
					var cd: float = [game.mount_cd,game.evade_cd,game.dash_cd,game.skill_cd,game.leap_cd][i]
					var label: String = ["下马" if riding else "上马","闪避","奔雷" if riding else "破浪","回风","飞瀑"][i]
					var key: String = ["V","空格","Q","E","F"][i]
					var s := "%s  %.1f"%[label,cd] if cd>0. else key+"  "+label
					text(s,size.x-699+i*146,size.y-42,23,Color(BLACK,.65) if cd>0. else JADE,false,true,3)
		"reward":
			text("渡厄已破" if game.boss else "一阵风清",x,y-175,87,BLACK,true,true)
			text("选一式心法，回复 18 点气血，迎接下一阵" if game.boss else "选一式心法，回复 18 点气血，下一阵迎战渡厄",x,y-104,23,JADE,false,true)
			cards.clear()
			for i in 3: cards.append(Rect2(x-530+360*i,y-50,340,206))
			var hot := pick(get_local_mouse_position())
			for i in 3:
				var rec := cards[i]
				var col := SEAL if i==hot else BLACK
				draw_rect(rec,Color(WHITE,.9 if i==hot else .66))
				stroke(rec.position.x,rec.position.y,rec.size.x,4.,col)
				var choice: Array = game.BUFFS[game.choices[i]]
				var cx := rec.get_center().x
				text(choice[0],cx,y+45,60,col,true,true)
				text(choice[1],cx,y+101,20,col,false,true)
				seal(str(i+1),Vector2(cx,y+154))
		"lost":
			text("墨尽",x,y-39,108,BLACK,true,true)
			text(("止于第 %d 阵   ·   轻触再战" if game.touch else "止于第 %d 阵   ·   按空格再战")%game.round_id,x,y+54,26,SEAL,false,true)
	if game.paused:
		draw_rect(Rect2(Vector2.ZERO,size),Color(WHITE,.87))
		text("歇笔",x,y-78,97,BLACK,true,true)
		text("左侧拖动移动    右侧长按斩连击    骑字上下马" if game.touch else "WASD   移动    J   连斩    空格   闪避    V   上下马    T   切换首阵与渡厄",x,y+5,26,BLACK,false,true)
		text("突   弓步破浪      风   回风扫阵      落   飞瀑落斩" if game.touch else "Q   弓步破浪，骑乘时改为奔雷冲锋     E   回风扫阵     F   飞瀑落斩",x,y+58,23,JADE,false,true)
		text("连击积墨，墨越浓，伤害越高。避开朱红预警，趁破绽反击。",x,y+110,22,JADE,false,true)
		text("轻触继续" if game.touch else "P   继续     R   重来     B   换景     H   隐藏界面     M   静音",x,y+201,21,BLACK,false,true)
