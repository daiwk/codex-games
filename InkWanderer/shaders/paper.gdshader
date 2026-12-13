shader_type canvas_item;
render_mode unshaded;
uniform sampler2D scene : hint_screen_texture, filter_linear, repeat_disable;
uniform sampler2D fiber : repeat_enable, filter_linear;
uniform float veil = 0.;
uniform float bruise = 0.;

void fragment() {
	vec2 px = SCREEN_PIXEL_SIZE;
	vec2 p = SCREEN_UV/px;
	vec3 grain = texture(fiber,p/512.).rgb-.5;
	vec2 uv = SCREEN_UV + px*(grain.xy*1.86+grain.z*.85);
	vec3 source=texture(scene,uv).rgb;
	vec3 bleed=(texture(scene,uv+px*vec2(.9,1.65)).rgb+texture(scene,uv-px*vec2(1.47,.6)).rgb)*.5;
	vec3 c=mix(source,min(source,bleed),.18);
	float v = length((SCREEN_UV-vec2(.5,.5))*vec2(.98,1.03));
	float pulp = grain.r*.094+grain.b*.09+grain.g*.114;
	c = mix(c,vec3(.968,.958,.91),veil+smoothstep(.49,.78,v)*.35);
	c += pulp*(.46+c.g*.61);
	c -= smoothstep(.33,.78,v)*vec3(.044,.056,.069);
	c = mix(c,vec3(.59,.048,.03),bruise*smoothstep(.31,.73,v)*.64);
	COLOR=vec4(c,1.);
}
