shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, fog_disabled;

varying vec2 sky;
varying float opacity;
void vertex() {
	// The drop rotates with its velocity. Reflected light stays uppermost.
	sky = INSTANCE_CUSTOM.xy;
	opacity = INSTANCE_CUSTOM.z;
}
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	p.y = -p.y;
	float h = dot(p, sky);
	float edge = length(vec2(p.x, p.y * (1.0 - p.x * 0.29)));
	float glint = smoothstep(-0.36, 0.23, h) + 0.28 * smoothstep(0.50, 0.87, edge);
	ALBEDO = mix(vec3(0.25, 0.36, 0.36), vec3(1.0), min(1.0, glint));
	ALPHA = opacity * (1.0 - smoothstep(0.64, 1.0, edge));
}
