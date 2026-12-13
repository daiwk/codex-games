shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, fog_disabled;

// Local x points along the stride. Preserve tiny wave crests at grazing angles.
varying vec4 wave;
void vertex() {
	wave = INSTANCE_CUSTOM;
}

float band(float d, float width) {
	float x = d / width;
	return 1.0 / (1.0 + x*x*x*x);
}

void fragment() {
	float age = wave.x;
	float strength = wave.y;
	float phase = wave.z * 6.283185;
	float radius = 0.069 + 0.87 * age * (1.48 - 0.48*age);
	vec2 p = UV * 2.0 - 1.0;
	// A moving heel pushes a small wake backwards. Two interfering capillary
	// waves ride the outward swell and break up its edge in reflected light.
	p.x += 0.052 * (1.0 - age);
	vec2 tangent = p / max(length(p), 0.001);
	float interference = sin(dot(p, vec2(25.0, 13.0)) + phase - age * 6.0);
	float chop = sin(dot(p, vec2(-11.0, 45.0)) - phase + age * 3.0);
	float d = length(p) - radius + 0.008 * interference + 0.004 * chop;
	float aa = min(fwidth(d) * 0.61, 0.060);
	float width = 0.009 + aa * 0.87;
	float split = width * 1.83;
	float crest = band(d, width);
	float trough = band(d + split, width * 1.14);
	float rear = d + 0.132 + age * 0.048 + 0.003 * chop;
	float wake = smoothstep(0.10, 0.27, radius) * (0.50 - 0.26 * tangent.x);
	crest += wake * band(rear, width);
	trough += wake * band(rear + split, width * 1.21);
	float glint = smoothstep(-0.89, 0.64, interference + 0.67 * chop);
	float light = crest * (0.23 + 0.77 * glint);
	float dark = trough * (0.25 + glint * 0.43) * (1.0 - 0.65 * light);
	// Brief foam flecks in the hollow behind the first crest.
	float foam = (1.0 - smoothstep(0.0, 0.28, age)) * smoothstep(0.23, 0.92, chop + interference);
	light += foam * (1.0 - smoothstep(0.02, 0.15, abs(d + 0.09)));
	float a = light + dark;
	ALBEDO = mix(vec3(0.095, 0.17, 0.17), vec3(1.0), light / max(0.001, a));
	ALPHA = min(1.0, a) * (0.42 + 0.57 * strength)
		* (1.0 - smoothstep(0.085, 1.0, age)) * (1.0 - smoothstep(0.91, 0.99, length(p)));
}
