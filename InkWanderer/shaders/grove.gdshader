shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;

// Vertex pigments are density, jade tint, wind strength, and surface kind.
// Input brush UVs run lengthwise on leaves, around the node on bamboo.
uniform sampler2D grain : repeat_enable, filter_linear_mipmap;
uniform float clock;
uniform bool airborne = false;
uniform vec3 figures[4];
varying vec3 pos;
varying float fade;

void vertex() {
	pos = VERTEX;
	fade = 1.;
	if (airborne) {
		float seed = UV2.x;
		float t = fract(clock * (0.105 + UV2.y * 0.081) + seed);
		float angle = clock * (1.8 + 2.0 * UV2.y) + seed * 110.;
		float flap = cos(angle * .73);
		vec3 delta = VERTEX;
		pos = vec3(seed * 21.0 - 11.8, (1.-t)*7. + .15, UV2.y*15.5-9.);
		pos += vec3(3.*t + .84*sin(angle*.61), .11*cos(angle), .38*flap);
		pos += delta.x * vec3(cos(angle), sin(angle), .63*flap)
			 + delta.y * vec3(-sin(angle)*flap, cos(angle)*flap, sin(angle*.73));
		fade = smoothstep(.0,.07,t) * (1.-smoothstep(.88,1.,t));
	} else {
		float w = sin(pos.z * .76 + pos.x * .52 - clock*1.76);
		float breeze = w * .09 + .044*sin(3.03*clock+pos.x*1.21 + pos.z);
		pos.x += COLOR.b * breeze;
		pos.y += COLOR.b * (.035 * w + .048*cos(clock*3.64+pos.x*1.66));
	}
	VERTEX = pos;
}

void fragment() {
	float clearance = 1.;
	// In the compressed space each upright figure is a sphere. Cut out a
	// feathered opening only where the camera ray would hit one behind us.
	if (!airborne && pos.y > .07) {
		vec3 squash = vec3(1.,.53,1.);
		vec3 ray = normalize((pos - CAMERA_POSITION_WORLD) * squash);
		float separation = 10.;
		for (int i=0; i<4; i++) {
			vec3 delta = (figures[i] - pos) * squash;
			float t = dot(delta,ray);
			separation = min(separation,length(delta - ray*t)+max(-t,0.)*2.5);
		}
		if (separation < 1.34) {
			clearance = smoothstep(.65,1.34,separation);
			float dot_pattern = fract(52.982 * fract(dot(FRAGCOORD.xy,vec2(.06711,.00584))));
			if (smoothstep(.57,.78,separation) <= dot_pattern) discard;
		}
	}
	vec2 p = pos.xy + vec2(pos.z*.42, pos.z*.84);
	float haze = texture(grain, p*.057 - vec2(.008*clock, 0.)).r;
	float wash = texture(grain, p*.24).r;
	float fibre = texture(grain, p*1.32).r;
	float stain = COLOR.r * (.92 + wash * .17 + (fibre-.5)*.25);
	if (COLOR.a > .9) { // long, dry marks on the culms
		float streak = texture(grain, vec2(UV.x*2.0,UV.y*.08)+pos.z*.13).r;
		stain *= .80 + .42*streak + .12*smoothstep(.54,.63,streak);
		stain += .15*smoothstep(.96,1.,UV.y) + .07*(1.-smoothstep(.0,.17,UV.y));
	} else if (COLOR.a > .55) { // broken ink and fine contours on stone
		float fracture = texture(grain, p*vec2(.64,.24) + pos.y*.28).r;
		stain = stain * (.45+.79*wash)
				+ smoothstep(.49,.59,fracture)*.11
				+ smoothstep(.53,.63,fibre)*.085;
	} else { // a tapered white vein in the larger leaves
		stain *= 1. - .18*(1.-smoothstep(.0,.075,abs(UV.y-.5)))*(1.-UV.x);
	}
	float fog = smoothstep(6.7,17.,length(pos.xz)+.85*haze);
	float ground_mist = (1.-smoothstep(.04,2.+1.6*haze,pos.y)) * smoothstep(7.6,10.7,length(pos.xz));
	stain = stain * (1. - fog * .95) * (1. - ground_mist) + .048*ground_mist;
	stain *= fade * clearance;
	vec3 paper = vec3(.957,.945,.906);
	vec3 ink = mix(vec3(.051,.075,.075),vec3(.096,.319,.246),COLOR.g);
	ALBEDO = mix(paper,ink,clamp(stain,0.,1.));
}
