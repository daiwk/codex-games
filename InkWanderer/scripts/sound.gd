extends Node

# Routes combat cues in screen coordinates, independently of the moving 3D camera.
const CUES := {
	"cut1": preload("res://assets/sound/cut1.wav"),
	"cut2": preload("res://assets/sound/cut2.wav"),
	"cut3": preload("res://assets/sound/cut3.wav"),
	"enemy": preload("res://assets/sound/enemy.wav"),
	"hit": preload("res://assets/sound/hit.wav"),
	"heavy": preload("res://assets/sound/heavy.wav"),
	"hurt": preload("res://assets/sound/hurt.wav"),
	"evade": preload("res://assets/sound/evade.wav"),
	"skill": preload("res://assets/sound/skill.wav"),
	"death": preload("res://assets/sound/death.wav"),
	"step": preload("res://assets/sound/step.wav"),
	"select": preload("res://assets/sound/select.wav"),
	"win": preload("res://assets/sound/win.wav"),
	"lose": preload("res://assets/sound/lose.wav")
}

var score: AudioStreamPlayer
var voices: Array[AudioStreamPlayer2D] = []
var next_voice := 0
var recent := {}
var rng := RandomNumberGenerator.new()

func _ready() -> void:
	if DisplayServer.get_name()=="headless": return
	score = AudioStreamPlayer.new()
	rng.seed = 1017
	var music: AudioStreamOggVorbis = preload("res://assets/sound/grove.ogg")
	music.loop = true
	score.stream = music
	add_child(score)
	score.play()
	for i in 16:
		var voice := AudioStreamPlayer2D.new()
		voice.max_distance = 10000
		voice.attenuation = 0
		voice.panning_strength = 2
		add_child(voice)
		voices.append(voice)

func play(cue: String, pan: float = 0.0) -> void:
	# Coalesce multi-target hits in simulation time, including offline captures.
	if not score: return
	var tick := Engine.get_physics_frames()
	if not CUES.has(cue) or tick - recent.get(cue, -100) < 3:
		return
	recent[cue] = tick
	var voice := voices[next_voice]
	next_voice = (next_voice + 1) % voices.size()
	var rect := get_viewport().get_visible_rect()
	var point := rect.get_center() + Vector2(rect.size.x * .29 * clampf(pan, -1, 1), 0)
	voice.global_position = get_viewport().get_canvas_transform().affine_inverse() * point
	voice.stream = CUES[cue]
	voice.pitch_scale = 1.0 if cue in ["win", "lose", "skill", "select"] else rng.randf_range(.93, 1.08)
	voice.play()

# A capture runner can stop active streams a few mixer buffers before quitting.
func stop_all() -> void:
	if not score: return
	score.stop()
	score.stream = null
	for voice in voices:
		voice.stop()
		voice.stream = null
