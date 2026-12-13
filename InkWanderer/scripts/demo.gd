extends RefCounted

# An input performance, using the same cooldowns, aim assist and collision
# checks as the keyboard. Times are wall-clock seconds including hit stops.
var cursor := 0
const SCORE = [
	[.42,"strike"],[.71,"strike"],[1.12,"strike"],
	[1.94,"evade"],[2.68,"strike"],[3.01,"strike"],[3.44,"strike"],
	[4.44,"skill"],[5.42,"evade"],[6.14,"strike"],[6.47,"strike"],[6.92,"strike"],
	[7.81,"evade"],[8.56,"strike"],[8.89,"strike"],[9.33,"strike"],
	[10.14,"evade"],[11.17,"evade"],[11.96,"strike"],
	[12.79,"skill"],[13.84,"strike"],[14.14,"strike"]
]
const DUEL = [
	[.22,"lunge"],[.92,"strike"],[1.46,"evade"],[2.16,"flight"],[3.14,"strike"],
	[3.58,"skill"],[4.56,"mount"],[5.38,"lunge"],[6.05,"strike"],[6.54,"strike"],
	[7.06,"strike"],[7.84,"evade"],[8.48,"flight"],[9.53,"lunge"],[10.23,"skill"],
	[11.16,"mount"],[11.54,"strike"],[12.07,"strike"],[12.55,"strike"],
	[13.36,"lunge"],[14.07,"flight"]]

func duel(game) -> Vector3:
	var t: float = game.realtime
	if cursor<DUEL.size() and t>=DUEL[cursor][0]:
		game.queue_action(DUEL[cursor][1])
		cursor+=1
	var delta: Vector3 = game.boss.position-game.player.position
	if not game.boss.hp or t<.22: return Vector3.ZERO
	if game.request=="evade": return delta.normalized().rotated(Vector3.UP,1.53)
	if (t>4.59 and t<5.33) or (t>8.16 and t<8.48): return delta.normalized().rotated(Vector3.UP,1.94)
	return delta.normalized() if delta.length()>2.08 else Vector3.ZERO

func input(game) -> Vector3:
	if game.boss: return duel(game)
	var t: float = game.realtime-25./60.
	if t<.016: return Vector3.ZERO
	if cursor<SCORE.size() and t>=SCORE[cursor][0]:
		game.queue_action(SCORE[cursor][1])
		cursor += 1
	var a = game.nearest()
	if not a: return Vector3.ZERO
	var to: Vector3 = a.position-game.player.position
	if game.request=="evade":
		return to.normalized().rotated(Vector3.UP,1.26 if t<6.5 else -1.31)
	if t>10.48 and t<11.15: return to.normalized().rotated(Vector3.UP,1.25)
	if to.length()>1.94: return to.normalized()
	return Vector3.ZERO
