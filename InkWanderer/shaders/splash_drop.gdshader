shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, fog_disabled;

varying float sharp;
void vertex() {
	sharp = INSTANCE_CUSTOM.x;
}
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float d = mix(length(vec2(p.x, p.y * (1.1 - p.x * 0.55))), abs(p.x) + abs(p.y), sharp);
	ALBEDO = COLOR.rgb;
	ALPHA = COLOR.a * (1.0 - smoothstep(mix(0.67, 0.12, sharp), 1.0, d));
}
