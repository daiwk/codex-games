extends Node3D

signal building_destroyed(at: Vector3)

const Region = preload("res://scripts/arena.gd")
const Terrain = preload("res://scripts/stage_terrain.gd")

const X_LIMIT := Terrain.CAMPAIGN_X_LIMIT
const START_Z := Terrain.CAMPAIGN_START_Z
const SHORE_Z := Terrain.CAMPAIGN_SHORE_Z
const COAST_ORIGIN_Z := Terrain.CAMPAIGN_COAST_ORIGIN_Z
const SUPPLY_POINTS := [Vector2(0, -43), Vector2(0, -121), Vector2(0, -171)]
const DEFENSE_POINT := Vector2(0, -214)
const FIELD_GRADES := [Color("#b2ae9c"), Color("#959f99"), Color("#b6b09c")]

var cover_rects: Array[Rect2] = []
var _regions: Array[Region] = []
var _pine_mesh: ArrayMesh
var _rock_mesh: ArrayMesh


func _ready() -> void:
	name = "CampaignBattlefield"
	add_child(Terrain.campaign_ground())
	add_child(Terrain.sea(COAST_ORIGIN_Z))
	_add_region(0, 0.0)
	_add_region(1, -75.0)
	_add_region(1, -133.0, 1)
	_add_region(2, COAST_ORIGIN_Z)
	_update_cover_rects()
	_add_boundary()
	_add_utility_line()
	for index in SUPPLY_POINTS.size():
		var supply: Vector2 = SUPPLY_POINTS[index]
		_add_supply_depot(supply + Vector2(6.3 if index == 1 else -6.3, 0.0))


func ground_height(at: Vector2) -> float:
	return Terrain.campaign_height(at)


func road_center(z: float) -> float:
	return Terrain.campaign_road(z)


func position_on_ground(at: Vector2, lift := 0.0) -> Vector3:
	return Vector3(at.x, ground_height(at) + lift, at.y)


func is_ground_navigable(at: Vector2) -> bool:
	return absf(at.x) <= X_LIMIT and at.y >= SHORE_Z and at.y <= START_Z


func navigation_region(clearance: float) -> Rect2i:
	var first := Vector2i(ceili(-X_LIMIT + clearance), ceili(SHORE_Z + clearance))
	var last := Vector2i(floori(X_LIMIT - clearance), floori(START_Z - clearance))
	return Rect2i(first, last - first + Vector2i.ONE)


func damage_building(collider: Object, damage: int) -> bool:
	for region in _regions:
		if region.damage_building(collider, damage):
			return true
	return false


func damage_buildings_in_area(center: Vector3, radius: float, damage: int) -> void:
	for region in _regions:
		region.damage_buildings_in_area(center, radius, damage)


func building_info(collider: Object) -> Dictionary:
	for region in _regions:
		var info := region.building_info(collider)
		if not info.is_empty():
			return info
	return {}


func building_snapshots() -> Array[Dictionary]:
	var snapshots: Array[Dictionary] = []
	for region in _regions:
		snapshots.append_array(region.building_snapshots())
	return snapshots


func reset_buildings() -> void:
	for region in _regions:
		region.reset_buildings()
	_update_cover_rects()


func _add_region(zone: int, origin_z: float, variant := 0) -> void:
	var region := Region.new()
	region.configure_region(zone, origin_z, ground_height, variant)
	region.building_destroyed.connect(_on_building_destroyed)
	_regions.append(region)
	add_child(region)
	var field := region.get_node_or_null("FieldGrass") as MultiMeshInstance3D
	if field != null:
		var grass := field.material_override as StandardMaterial3D
		grass.albedo_color = FIELD_GRADES[zone]
	if zone == 1:
		_detail_hill_silhouettes(region)


func _detail_hill_silhouettes(region: Region) -> void:
	if _pine_mesh == null:
		var foliage := CylinderMesh.new()
		foliage.top_radius = 0.012
		foliage.bottom_radius = 0.50
		foliage.height = 1.0
		foliage.radial_segments = 16
		foliage.rings = 3
		_pine_mesh = _weathered_mesh(foliage, 0.50, 0.15, 31)
		var stone := SphereMesh.new()
		stone.radial_segments = 11
		stone.rings = 6
		_rock_mesh = _weathered_mesh(stone, 0.39, 0.08, 53)
	var pines := region.get_node("MountainPines") as MultiMeshInstance3D
	pines.multimesh.mesh = _pine_mesh
	var rocks := region.get_node("ExposedRock") as MultiMeshInstance3D
	rocks.multimesh.mesh = _rock_mesh


func _weathered_mesh(source: PrimitiveMesh, spread: float, lift: float, seed_value: int) -> ArrayMesh:
	var arrays := source.get_mesh_arrays()
	var vertices: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var colors := PackedColorArray()
	var noise := FastNoiseLite.new()
	noise.seed = seed_value
	noise.frequency = 6.2
	for index in vertices.size():
		var point := vertices[index]
		var roughness := noise.get_noise_3dv(point)
		var profile := 1.0 + spread * roughness
		vertices[index] = Vector3(point.x * profile, point.y + lift * roughness, point.z * profile)
		var shade := 0.83 + 0.20 * roughness + 0.10 * point.y
		colors.append(Color(shade, shade, shade))
	arrays[Mesh.ARRAY_VERTEX] = vertices
	arrays[Mesh.ARRAY_COLOR] = colors
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh


func _update_cover_rects() -> void:
	cover_rects.clear()
	for region in _regions:
		var offset := Vector2(region.position.x, region.position.z)
		for cover: Rect2 in region.cover_rects:
			cover_rects.append(Rect2(cover.position + offset, cover.size))


func _on_building_destroyed(at: Vector3) -> void:
	_update_cover_rects()
	building_destroyed.emit(at)


func _add_boundary() -> void:
	var length := START_Z - SHORE_Z
	for side: float in [-1.0, 1.0]:
		_add_border("MapSide", Vector3(side * (X_LIMIT + 0.3), 9.0, (START_Z + SHORE_Z) * 0.5),
			Vector3(0.6, 60.0, length + 1.2))
	_add_border("MapRear", Vector3(0.0, 8.0, START_Z + 0.3), Vector3(X_LIMIT * 2.0, 60.0, 0.6))
	_add_border("SurfLimit", Vector3(0.0, -3.0, SHORE_Z - 2.0), Vector3(X_LIMIT * 2.0, 10.0, 4.0))


func _add_border(label: String, at: Vector3, size: Vector3) -> void:
	var border := StaticBody3D.new()
	border.name = label
	border.position = at
	border.collision_layer = BattleUnit.COVER_LAYER
	border.collision_mask = 0
	var collider := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = size
	collider.shape = box
	border.add_child(collider)
	add_child(border)


func _add_supply_depot(center: Vector2) -> void:
	var depot := Node3D.new()
	depot.name = "FieldSupplyDepot"
	depot.position = position_on_ground(center)
	add_child(depot)
	var timber := _depot_material(Color("#52483b"))
	var olive := _depot_material(Color("#555e47"))
	var trim := _depot_material(Color("#827963"))
	var canvas := _depot_material(Color("#8e8b6d"))
	var cream := _depot_material(Color("#e1ddcc"))
	for x in [-1.62, 1.62]:
		for z in [-0.89, 0.89]:
			var below := ground_height(center + Vector2(x, z)) - depot.position.y
			var pole_height := 2.38 - below
			_depot_box(depot, Vector3(x, below + pole_height * 0.5, z), Vector3(0.12, pole_height, 0.12), timber)
	var roof := _depot_box(depot, Vector3(0.0, 2.37, 0.0), Vector3(3.72, 0.12, 2.26), canvas)
	roof.rotation.x = 0.10
	for seam in [-1.14, 0.0, 1.14]:
		_depot_box(roof, Vector3(seam, 0.064, 0.0), Vector3(0.035, 0.016, 2.22), trim)
	for hem in [-1.07, 1.07]:
		_depot_box(roof, Vector3(0.0, -0.11, hem), Vector3(3.65, 0.19, 0.037), canvas)
	for stack in 3:
		var x := -1.0 + float(stack)
		var base := ground_height(center + Vector2(x, 0.0)) - depot.position.y
		_depot_box(depot, Vector3(x, base + 0.33, 0.0), Vector3(0.84, 0.66, 0.91), olive)
		for rail in [-0.27, 0.27]:
			_depot_box(depot, Vector3(x + rail, base + 0.408, 0.0), Vector3(0.13, 0.72, 0.95), trim)
		_depot_box(depot, Vector3(x, base + 0.42, 0.47), Vector3(0.21, 0.071, 0.032), timber)
	_depot_box(depot, Vector3(0.0, 0.88, 0.20), Vector3(0.66, 0.52, 0.76), timber)
	_depot_box(depot, Vector3(0.0, 2.93, 0.95), Vector3(0.86, 0.86, 0.10), olive)
	for direction: float in [-1.0, 1.0]:
		var anchor := Vector3(0.0, 2.93, 0.95 + direction * 0.06)
		_depot_box(depot, anchor, Vector3(0.52, 0.15, 0.045), cream)
		_depot_box(depot, anchor, Vector3(0.15, 0.52, 0.045), cream)


func _add_utility_line() -> void:
	var row := Node3D.new()
	row.name = "DistantUtilityLine"
	add_child(row)
	var wood := _depot_material(Color("#5d5548"))
	var insulator := _depot_material(Color("#b4b0a1"))
	var wire_material := _depot_material(Color("#3d4141"))
	var wire := SurfaceTool.new()
	wire.begin(Mesh.PRIMITIVE_LINES)
	var previous := Vector3.ZERO
	for index in 5:
		var at := position_on_ground(Vector2(-X_LIMIT - 3.5 - 0.22 * index, 26.0 - 21.0 * index))
		_depot_box(row, at + Vector3.UP * 2.67, Vector3(0.20, 5.5, 0.22), wood)
		_depot_box(row, at + Vector3.UP * 5.17, Vector3(1.39, 0.12, 0.12), wood)
		var connector := at + Vector3.UP * 5.26
		for side in [-0.56, 0.56]:
			var offset: Vector3 = Vector3.RIGHT * side
			_depot_box(row, connector + offset, Vector3(0.10, 0.13, 0.10), insulator)
			if index == 0:
				continue
			for span in 8:
				for step in [span, span + 1]:
					var t := float(step) / 8.0
					var sag := Vector3.DOWN * sin(t * PI) * 0.82
					wire.add_vertex(previous.lerp(connector, t) + offset + sag)
		previous = connector
	var cables := MeshInstance3D.new()
	cables.mesh = wire.commit()
	cables.material_override = wire_material
	cables.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	row.add_child(cables)


func _depot_box(parent: Node3D, at: Vector3, size: Vector3, material: Material) -> MeshInstance3D:
	var instance := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	instance.mesh = mesh
	instance.material_override = material
	instance.position = at
	parent.add_child(instance)
	return instance


func _depot_material(tint: Color) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = tint
	material.roughness = 0.94
	return material
