shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;
uniform float charge;
uniform float flash;
uniform float fade;
void fragment() {
	vec3 c = COLOR.rgb;
	float dye = smoothstep(.08,.24,c.r-c.g);
	c = mix(c,vec3(1.,.21,.059),dye*charge*.87);
	c += vec3(.14,.022,.01)*charge*charge;
	ALBEDO = mix(c,vec3(.988,.961,.841),flash);
	if (fade>0. && fract(sin(dot(floor(FRAGCOORD.xy),vec2(13.27,7.76)))*3127.92)<fade) discard;
}
