shader_type spatial;
render_mode unshaded,shadows_disabled;
uniform sampler2D grain : repeat_enable,filter_linear_mipmap;
uniform float clock;
varying vec3 world;

void vertex(){ world = VERTEX; }

float line(float d, float w) {
	return 1.0-smoothstep(w,w+.017,abs(d));
}

void fragment() {
	vec2 p = world.xz;
	vec2 t = vec2(-clock*.038,clock*.095);
	float tide = texture(grain,p*vec2(.053,.62)+t*.39).r;
	float ripple = texture(grain,p*vec2(.182,2.22)+t).r;
	float glint = texture(grain,p*vec2(.78,6.9)+t*2.).r;
	float pool = texture(grain,p*.16+t*.15).r;
	float brush = texture(grain,p*1.73+t*.26).r;
	p += vec2(tide-.5,ripple-.5)*.068 + (brush-.5)*.12 + (pool-.5)*.13;
	float r = length(p);
	float a = atan(p.y,p.x)+.37+.024*clock;
	vec2 q = r*vec2(cos(a),sin(a));
	// Two lobes read through the water, with dry broken strokes at the lip.
	float curve = length(vec2(q.x,abs(q.y)-3.16))-3.16;
	float ink_half = q.y<0. ? min(q.x,curve) : max(q.x,-curve);
	float yin = smoothstep(-.064,.064,-ink_half);
	float eye = 1.-smoothstep(.39,.47,length(vec2(q.x,abs(q.y)-3.16)));
	yin = mix(yin,1.-yin,eye);
	float fiber = texture(grain,vec2(r*2.43,a*.52)).r;
	float ring = 1.-smoothstep(6.09,6.39,r);
	float s = ring*(.11+.25*pool+.12*ripple+.09*brush)*yin;
	s += ring*(.45*line(curve,.032)*(.15+pool));
	s += (.53*line(r-6.22,.09)+.26*line(r-6.48,.026)+.46*line(r-7.83,.036)+.44*line(r-7.98,.024))*smoothstep(.26,.62,fiber*.54+.46*brush);
	float j = floor(mod(a+.392699,6.2831853)/.785398);
	float local = (fract((a+.392699)/.785398)-.5)*.785398;
	vec2 mark = vec2(sin(local),cos(local))*r;
	float row = clamp(floor((mark.y-6.65)/.282),0.,2.);
	float bit = mod(floor((j+1.)/exp2(row)),2.);
	float bars = (1.-smoothstep(1.27,1.31,abs(mark.x)))*line(mark.y-6.81-row*.282,.073);
	s += bars*max(bit,smoothstep(.116,.16,abs(mark.x)))*(.4*pool+.27);
	float sheen = smoothstep(.46,.86,glint*.55+ripple*.45);
	float wake = (.24*ripple+.13*tide+.18*glint+.17*pool-.3);
	float fade = 1.-smoothstep(7.6,14.,r);
	float pigment = (s+.137*wake+.053*pool)*(1.-.37*sheen)*fade;
	vec3 paper = vec3(.935,.931,.909);
	vec3 c = mix(paper,vec3(.037,.071,.078),clamp(pigment,0.,1.));
	c += vec3(.081*sheen+.11*(tide-.5)+.06*(glint-.5))*fade;
	ALBEDO = c;
}
