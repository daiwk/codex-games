shader_type spatial;
render_mode unshaded, shadows_disabled, cull_disabled, depth_draw_never;
uniform sampler2D portrait : repeat_disable, filter_linear_mipmap;
uniform sampler2D grain : repeat_enable, filter_linear_mipmap;
uniform float clock;
uniform float depth;
uniform float tint;
uniform bool mirror;
varying vec3 world;

void vertex() {
	world = (MODEL_MATRIX * vec4(VERTEX,1.)).xyz;
}

void fragment() {
	vec2 p = world.xy;
	float transparency = 1.;
	if (mirror) {
		vec3 ray = world - CAMERA_POSITION_WORLD;
		vec3 image = world + ray * ((-depth-world.z)/ray.z);
		p = vec2(image.x,-image.y);
		vec2 waves = vec2(world.x*.034,world.z*.68 + clock*.079);
		float wave = texture(grain,waves).r;
		float ripple = texture(grain,waves*vec2(3.1,2.71)+clock*vec2(.02,-.44)).r;
		float distance_from_shore = smoothstep(.01,2.9,p.y);
		p += (wave-.5)*vec2(.26,.57)*distance_from_shore +
			(ripple-.5)*vec2(.14,.21)*distance_from_shore;
		transparency = .59 * smoothstep(6.78,9.,-world.z) *
			(1.-distance_from_shore*.86)*(.49+.66*smoothstep(.26,.59,ripple));
	}
	float fog = texture(grain,p*vec2(.023,.137)+vec2(clock*.006,depth)).r;
	float brush = texture(grain,p*vec2(.072,.32)-vec2(clock*.012,.2)).r;
	vec2 uv = vec2(.5+p.x/64.,1.-p.y*.1);
	float wash = texture(portrait,uv).r;
	float ink = smoothstep(.008,.2,wash);
	float mist = smoothstep(.30,.8,fog*.74+brush*.26);
	float banks = smoothstep(.76,.96,tint);
	float fog_line = 1.-smoothstep(0.,1.79,p.y+brush*.42-.39);
	float contrast = (.9+.1*banks) * (1.-.53*mist*(1.-.62*banks));
	float value = clamp(pow(max(0.,wash),.84)*contrast*tint*1.14,0.,1.);
	float edge = 1.-smoothstep(27.,31.9,abs(p.x));
	ALBEDO = mix(vec3(.936,.934,.906),vec3(.042,.052,.054),value);
	ALPHA = ink * transparency * mix(.71,1.,tint) * (1.-fog_line*(1.-banks)) * edge;
}
