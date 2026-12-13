shader_type spatial;
render_mode unshaded,cull_disabled,depth_draw_never;
uniform float ink;
uniform bool hostile;
uniform bool wave;

float hash(vec2 p){
	vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));
	h+=dot(h,h.yzx+19.19);
	return fract((h.x+h.y)*h.z);
}
float noise(vec2 p){
	vec2 i=floor(p), f=fract(p);
	f=f*f*(3.-2.*f);
	return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
void fragment(){
	float u=UV.x, v=UV.y;
	v+=(noise(vec2(u*4.,v*2.))-.5)*.043;
	float fiber=noise(vec2(u*4.,v*126.));
	float dry=noise(vec2(u*2.,v*36.));
	float wash=noise(vec2(u*6.,v*9.));
	float pressure=smoothstep(.0,.29,v+wash*.17-.08)*(1.-smoothstep(.83,1.,v));
	float split=smoothstep(.2,.56,fiber*.4+dry*.4+wash*.2+pressure*.22-u*.31);
	float ridge=smoothstep(.725,.77,v)*(1.-smoothstep(.79,.862,v));
	float white=smoothstep(.86,.885,v)*(1.-smoothstep(.898,.918,v));
	vec3 deep=mix(vec3(.168,.366,.349),vec3(.017,.021,.027),ink);
	vec3 tint=hostile ? vec3(.65,.116,.055) : vec3(.16,.52,.435);
	vec3 c=mix(deep,tint,clamp((1.-pressure)*.61+ridge*.62+wash*.13,0.,1.));
	c=mix(c,vec3(1.,.98,.86),white*.93);
	float a=pressure*(.45+ink*.42+fiber*.34)*split+ridge*.32+white;
	a+=smoothstep(.947,.97,v)*(1.-smoothstep(.975,1.,v))*split;
	ALBEDO=c;
	ALPHA=clamp(a,0.,.98)*smoothstep(0.,.48,1.-u+.26*(fiber-.55))*pow(max(0.,1.-u),.64)*(hostile?.69:1.)*(wave?1.:.92);
}
