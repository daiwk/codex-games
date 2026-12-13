shader_type spatial;
render_mode unshaded, shadows_disabled;
uniform sampler2D grain : repeat_enable, filter_linear_mipmap;
varying vec3 pos;

void vertex(){
	pos = VERTEX;
}
void fragment(){
	vec2 p=pos.xz;
	float cloud = texture(grain,p*.052).r;
	float blot = texture(grain,p*.176).r;
	float fine = texture(grain,p*.734).r;
	float bank = smoothstep(3.62,7.23,length(p)+cloud*2.-.85);
	float stroke = texture(grain,p*vec2(.039,.687)+fine*.076).r;
	float s = .055*cloud+.053*blot+.026*fine;
	s += bank*(smoothstep(.38,.88,blot*.68+cloud*.32)*.19+smoothstep(.59,.85,stroke)*.081);
	s *= 1.0-smoothstep(8.0,14.,length(p));
	ALBEDO = mix(vec3(.965,.956,.92),vec3(.36,.474,.435),s-.044);
}
