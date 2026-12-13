shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;
uniform sampler2D grain : repeat_enable, filter_linear_mipmap;
uniform float clock;
varying vec3 pos;
void vertex() {
	pos = VERTEX;
	float t = sin(pos.z*.76 + pos.x*.52 - clock*1.76);
	VERTEX.xz += vec2(t, cos(t+clock*2.5)) * COLOR.b * .096;
}
void fragment() {
	vec2 p = pos.xz;
	float a = texture(grain, p*.20).r;
	float b = texture(grain, p*.82).r;
	float strength = COLOR.r;
	if (COLOR.a > .5) {
		float dist = length(UV*2. - 1.);
		float d = dist + .48*(a-.5) + .2*(b-.5);
		strength *= 1. - smoothstep(.37,.92,d);
		strength *= .74 + .36*smoothstep(.42,.55,a);
	} else {
		strength *= .54 + .60*smoothstep(.32,.72,a);
		strength *= .47 + .53*smoothstep(1.,6.,length(p));
	}
	ALBEDO = mix(vec3(.19,.223,.212), vec3(.23,.37,.31), COLOR.g);
	ALPHA = strength * (.75+b*.5);
}
