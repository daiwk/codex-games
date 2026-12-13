shader_type spatial;
render_mode unshaded, cull_back, depth_draw_never;
uniform float clock;
uniform float opacity;
uniform vec3 tone;
varying float height;
varying vec2 pos;
void vertex(){
	vec3 p = (MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
	height = max(0.,p.y);
	p.y = -height;
	vec3 ray = p-CAMERA_POSITION_WORLD;
	vec3 at = CAMERA_POSITION_WORLD + ray*((.009-CAMERA_POSITION_WORLD.y)/min(-.001,ray.y));
	pos = at.xz;
	at.x += min(1.,height)*.033*sin(43.*at.z+clock*2.);
	VERTEX = (inverse(MODEL_MATRIX)*vec4(at,1.)).xyz;
}
void fragment(){
	float ripple = sin(92.*pos.y+pos.x*2.+clock*3.+sin(pos.y*37.-clock)*2.);
	float veil = smoothstep(.05,2.,height);
	ALBEDO=tone;
	ALPHA=opacity*(.395-.265*veil)*(.79+.21*ripple)*(1.-smoothstep(.56,1.,ripple)*veil);
}
