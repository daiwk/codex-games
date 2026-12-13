extends SceneTree
# Render the same scenery without actors for the offline Canvas build.
func _initialize():
	call_deferred("capture")

func capture():
	var game = preload("res://main.tscn").instantiate()
	root.add_child(game)
	game.hud.hide()
	for a in game.party: a.hide()
	for i in 16: await RenderingServer.frame_post_draw
	var out := ProjectSettings.globalize_path("res://minitool/art/")
	DirAccess.make_dir_recursive_absolute(out)
	var shot := root.get_texture().get_image()
	shot.convert(Image.FORMAT_RGB8)
	shot.resize(1344,756,Image.INTERPOLATE_LANCZOS)
	shot.save_webp(out+"lake.webp",true,.76)
	game.audio.stop_all()
	quit()
