shader_type spatial;
render_mode unshaded, shadows_disabled, cull_disabled, depth_draw_never;
uniform float clock;
varying float clarity;

void vertex() {
	float phase = UV.x*9. + clock*(5.4+UV.y*.97);
	float glide = .5+.5*sin(phase*.18+UV.y);
	vec3 body = VERTEX * UV2.x;
	body.y += abs(body.x)*sin(phase)*(.13+.64*glide);
	float x = mod(clock*.57 + 5.3,15.)-7.5 + UV.x;
	VERTEX = body + vec3(x,1.72+UV.y+.18*sin(clock*.91+UV.x*1.16),-12.2-UV.y*1.45);
	clarity = (1.-smoothstep(3.1,5.8,abs(x))) * UV2.x;
}
void fragment() {
	ALBEDO = vec3(.074,.088,.091);
	ALPHA = clarity * .91;
}
