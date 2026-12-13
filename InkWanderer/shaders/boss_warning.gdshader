shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled;
uniform float progress;
uniform float radius;
uniform float clock;
uniform bool rush;

float hash(vec2 p) {
	vec3 a = fract(vec3(p.xyx)*.1031);
	a += dot(a,a.yzx+31.71);
	return fract((a.x+a.y)*a.z);
}
float grain(vec2 p) {
	vec2 a = floor(p);
	vec2 t = smoothstep(vec2(0.),vec2(1.),fract(p));
	return mix(mix(hash(a),hash(a+vec2(1.,0.)),t.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),t.x),t.y);
}
float mark(float axis, float width) {
	float aa = clamp(fwidth(axis)*.67,.009,.048);
	return 1.-smoothstep(width,width+aa,abs(axis));
}
void fragment() {
	// All widths in metres. The unbroken outer line is the actual hit limit.
	vec2 p = (UV-.5) * (rush ? vec2(2.9,7.5) : vec2(radius*2.+.5));
	float d = length(p);
	float a = atan(p.x,p.y+.00001);
	float gap = radius-d;
	float fraction = d/radius;
	float along = a*radius;
	float seal = 0.;
	float point = 0.;
	if (rush) {
		gap = min(1.2-abs(p.x),3.5-abs(p.y));
		fraction = .5+p.y/7.;
		along = p.y;
		float arrow = p.y+abs(p.x)*.87-clock*.73-progress*progress*.41;
		seal = mark(fract(arrow)-.5,.055)*(1.-smoothstep(.53,.91,abs(p.x)));
		point = mark(abs(p.x)-.96,.02);
	} else {
		float n = radius > 4. ? 12. : 8.;
		float petals = abs(fract(a*n/6.283185+.5)-.5);
		float facet = abs(petals*1.49)+abs(gap-.31);
		seal = mark(facet-.175,.022);
		point = mark(gap-.18,.018)*smoothstep(.13,.25,petals);
		if (radius > 4.) {
			float arc = sin(a*5.-clock*1.8);
			seal += mark(gap-.58-.11*arc,.023)*smoothstep(-.41,.56,arc);
		}
	}
	float load = grain(vec2(along*.84,gap*31.));
	float fibre = grain(vec2(along*2.1,gap*83.));
	float dry = smoothstep(.16,.78,load*.54+fibre*.46);
	float edge = mark(gap,.028);
	float lip = mark(gap-.066,.013);
	float brush = mark(gap-.067,.09+.092*dry)*dry;
	float inside = smoothstep(-.024,.041,gap);
	float lead = (progress-fraction)*(rush?7.:radius);
	float advancing = mark(lead,.039+.034*load)*inside;
	float fill = (.089+.093*progress+.058*smoothstep(-.04,.1,lead))*inside;
	float warning = smoothstep(.68,1.,progress);
	float last = smoothstep(.91,1.,progress);
	float pattern = clamp((seal*.77+point*.54)*inside,0.,1.);
	float alpha = max(edge,max(brush,pattern))+.69*lip+advancing*.81+fill+last*.15*inside;
	vec3 red = mix(vec3(.51,.034,.021),vec3(.94,.136,.057),progress);
	vec3 ink = mix(red*.8,red,clamp(edge+pattern+advancing,0.,1.));
	float glint = max(lip*.91,max(advancing*.39,edge*warning*.73));
	ink = mix(ink,vec3(1.,.907,.707),glint);
	ALBEDO = ink;
	ALPHA = min(.978,alpha)*(.74+.26*smoothstep(0.,.084,progress));
}
