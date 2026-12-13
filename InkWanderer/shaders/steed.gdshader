shader_type spatial;
render_mode unshaded, cull_disabled;
uniform sampler2D coat : source_color;
uniform bool saddle;
void fragment() {
	vec3 dye = texture(coat, UV).rgb;
	float v = dot(dye,vec3(.45,.40,.15));
	float l = dot(NORMAL, normalize(vec3(-.52,.79,.33)));
	float shade = smoothstep(-.62,.08,l)*.36+smoothstep(.09,.19,l)*.33+smoothstep(.35,.86,l)*.31;
	float edge = smoothstep(.053,.35,abs(dot(NORMAL,VIEW)));
	vec3 ink = vec3(.026,.045,.048);
	vec3 pigment = mix(vec3(.26,.31,.30),vec3(.84,.86,.80),smoothstep(.31,.72,v));
	if(saddle) {
		pigment = mix(vec3(.36,.105,.066),vec3(.79,.669,.468),smoothstep(.41,.76,v));
	}
	float thickness = (0.13 + 0.92*shade) * smoothstep(.018,.25,v);
	ALBEDO = mix(ink, pigment, thickness * edge);
}
