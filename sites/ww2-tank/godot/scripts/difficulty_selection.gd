extends Control

signal confirmed

const Difficulty := preload("res://scripts/campaign_difficulty.gd")
const DESCRIPTIONS := [
	"敌军较少，攻击和防御较低",
	"敌军保持常规编制和战力",
	"敌军更多，攻击和防御更高",
]
const PAPER := Color("#e9e4d6")
const MUTED := Color("#b2c0bd")
const BRASS := Color("#dfb471")
const PANEL := Color("#121c22")
const SLATE := Color("#24333b")
const BORDER := Color("#50656d")


class RouteMap extends Control:
	const PHASES := ["平原", "群山", "滩头"]
	const STATIONS := [Vector2(0.14, 0.59), Vector2(0.48, 0.42), Vector2(0.80, 0.55)]
	const RELIEF := Color("#59716e87")

	func _ready() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		resized.connect(queue_redraw)

	func _draw() -> void:
		var frame := Rect2(Vector2.ZERO, size)
		draw_rect(frame, Color("#17262d"))
		var coast := PackedVector2Array([
			_point(Vector2(0.84, 0.0)), _point(Vector2(0.90, 0.18)), _point(Vector2(0.85, 0.37)),
			_point(Vector2(0.92, 0.63)), _point(Vector2(0.86, 0.94)),
		])
		var sea := coast.duplicate()
		sea.append(_point(Vector2(1.0, 0.94)))
		sea.append(_point(Vector2(1.0, 0.0)))
		draw_colored_polygon(sea, Color("#203b49"))
		for index in range(1, 10):
			var x := float(index) * 0.1
			draw_line(_point(Vector2(x, 0.0)), _point(Vector2(x, 0.94)), Color("#526a7048"), 1.0)
		for index in range(1, 5):
			var y := float(index) * 0.2
			draw_line(_point(Vector2(0.0, y)), _point(Vector2(1.0, y)), Color("#526a7048"), 1.0)
		draw_polyline(coast, Color("#88a6a5bc"), 1.1, true)
		_draw_contours(Vector2(0.43, 0.29), Vector2(0.20, 0.25))
		_draw_contours(Vector2(0.60, 0.66), Vector2(0.18, 0.23))
		var route := PackedVector2Array([
			_point(STATIONS[0]), _point(Vector2(0.23, 0.60)), _point(Vector2(0.31, 0.49)),
			_point(Vector2(0.37, 0.53)), _point(STATIONS[1]), _point(Vector2(0.58, 0.37)),
			_point(Vector2(0.65, 0.46)), _point(Vector2(0.71, 0.45)), _point(STATIONS[2]),
		])
		draw_polyline(route, PANEL, 6.0, true)
		draw_polyline(route, BRASS, 2.0, true)
		for index in STATIONS.size():
			var station := _point(STATIONS[index])
			draw_line(station + Vector2.DOWN * 8.0, Vector2(station.x, size.y - 31.0), Color("#758d8caa"), 1.0, true)
			draw_circle(station, 6.5 if index == 2 else 5.5, PANEL, true, -1.0, true)
			draw_circle(station, 6.5 if index == 2 else 5.5, BRASS, false, 1.2, true)
			draw_circle(station, 2.0, BRASS)
			draw_string(get_theme_default_font(), Vector2(station.x - 34.0, size.y - 13.0), PHASES[index],
				HORIZONTAL_ALIGNMENT_CENTER, 68.0, 15, PAPER)
		draw_rect(frame.grow(-0.5), BORDER, false, 1.0)

	func _point(at: Vector2) -> Vector2:
		return Vector2(15.0, 14.0) + at * Vector2(size.x - 30.0, size.y - 42.0)

	func _draw_contours(center: Vector2, extent: Vector2) -> void:
		for ring in [0.45, 0.64, 0.82, 1.0]:
			var line := PackedVector2Array()
			for sample in range(49):
				var angle := TAU * float(sample) / 48.0
				var shape := 1.0 + 0.12 * sin(angle * 3.0 + center.x * 8.0) + 0.06 * cos(angle * 5.0)
				line.append(_point(center + Vector2.from_angle(angle) * extent * ring * shape))
			draw_polyline(line, RELIEF, 1.0, true)

var _selected := Difficulty.DEFAULT
var _buttons: Array[Button] = []


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var frame := PanelContainer.new()
	frame.add_theme_stylebox_override("panel", _surface(PANEL, BORDER, 28))
	add_child(frame)
	frame.set_anchors_preset(Control.PRESET_CENTER)
	frame.offset_left = -516
	frame.offset_right = 516
	frame.offset_top = -250
	frame.offset_bottom = 250
	var stack := VBoxContainer.new()
	stack.add_theme_constant_override("separation", 17)
	frame.add_child(stack)

	var briefing := HBoxContainer.new()
	briefing.add_theme_constant_override("separation", 28)
	stack.add_child(briefing)
	var briefing_text := VBoxContainer.new()
	briefing_text.alignment = BoxContainer.ALIGNMENT_CENTER
	briefing_text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	briefing_text.add_theme_constant_override("separation", 17)
	briefing.add_child(briefing_text)
	var accent := ColorRect.new()
	accent.color = BRASS
	accent.custom_minimum_size = Vector2(68, 2)
	accent.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	accent.mouse_filter = Control.MOUSE_FILTER_IGNORE
	briefing_text.add_child(accent)
	var title := _label("二战：装甲战线", 54, PAPER)
	var weight := FontVariation.new()
	weight.base_font = get_theme_default_font()
	weight.variation_embolden = 0.35
	title.add_theme_font_override("font", weight)
	briefing_text.add_child(title)
	var orders := _label("率领 10 辆坦克、20 名步兵和 5 架飞机，守住滩头。", 19, MUTED)
	orders.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	briefing_text.add_child(orders)
	var route := RouteMap.new()
	route.custom_minimum_size = Vector2(421, 197)
	briefing.add_child(route)
	var rule := ColorRect.new()
	rule.color = BORDER
	rule.custom_minimum_size.y = 1.0
	rule.mouse_filter = Control.MOUSE_FILTER_IGNORE
	stack.add_child(rule)

	var heading := HBoxContainer.new()
	stack.add_child(heading)
	var prompt := _label("选择难度", 21, PAPER)
	prompt.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	heading.add_child(prompt)
	heading.add_child(_label("点击或按 1–3 直接出发", 16, MUTED))
	var choices := HBoxContainer.new()
	choices.add_theme_constant_override("separation", 12)
	stack.add_child(choices)
	for index in Difficulty.LEVELS.size():
		_add_choice(choices, index)
	_select_style()

	var keys := _label("WASD 移动   鼠标瞄准   空格开火   B 飞机投弹   Q 切换友军   Tab 鼠标", 15, MUTED)
	keys.size_flags_vertical = Control.SIZE_EXPAND_FILL
	keys.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
	stack.add_child(keys)


func selection() -> int:
	return _selected


func selection_label() -> String:
	return Difficulty.LEVELS[_selected]["label"]


func select(index: int) -> void:
	if index >= 0 and index < Difficulty.LEVELS.size():
		_selected = index
		_select_style()


func choice_rects() -> Array[Rect2]:
	var result: Array[Rect2] = []
	for button in _buttons:
		result.append(button.get_global_rect())
	return result


func _add_choice(parent: HBoxContainer, index: int) -> void:
	var button := Button.new()
	button.custom_minimum_size.y = 92
	button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	button.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	button.pressed.connect(_confirm.bind(index))
	parent.add_child(button)
	_buttons.append(button)

	var content := VBoxContainer.new()
	content.alignment = BoxContainer.ALIGNMENT_CENTER
	content.mouse_filter = Control.MOUSE_FILTER_IGNORE
	content.add_theme_constant_override("separation", 5)
	button.add_child(content)
	content.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	content.offset_left = 17
	content.offset_right = -17
	var title_row := HBoxContainer.new()
	title_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	title_row.add_theme_constant_override("separation", 12)
	content.add_child(title_row)
	var key := _label(str(index + 1), 16, BRASS)
	key.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	title_row.add_child(key)
	var title := _label(Difficulty.LEVELS[index]["label"], 26, PAPER)
	title_row.add_child(title)
	var description := _label(DESCRIPTIONS[index], 16, PAPER)
	content.add_child(description)


func _confirm(index: int) -> void:
	select(index)
	confirmed.emit()


func _select_style() -> void:
	for index in _buttons.size():
		var button := _buttons[index]
		var selected := index == _selected
		var face := SLATE if selected else Color("#18262d")
		button.add_theme_stylebox_override("normal", _surface(face, BRASS if selected else BORDER, 0))
		button.add_theme_stylebox_override("hover", _surface(Color("#2d424a"), BRASS, 0))
		button.add_theme_stylebox_override("pressed", _surface(Color("#344b54"), BRASS, 0))
		button.add_theme_stylebox_override("focus", _surface(Color.TRANSPARENT, PAPER, 0))


func _label(value: String, font_size: int, tint: Color) -> Label:
	var label := Label.new()
	label.text = value
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	label.add_theme_font_size_override("font_size", font_size)
	label.add_theme_color_override("font_color", tint)
	return label


func _surface(fill: Color, rim: Color, margin: float) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = fill
	box.border_color = rim
	box.set_border_width_all(1)
	box.content_margin_left = margin
	box.content_margin_right = margin
	box.content_margin_top = margin
	box.content_margin_bottom = margin
	return box
