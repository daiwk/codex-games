shader_type spatial;
render_mode unshaded, cull_disabled;
uniform bool woven;
uniform float charge;
uniform float flash;
void fragment(){
	vec3 c=COLOR.rgb;
	if(woven){
		float fiber=fract(UV.x*92.);
		float striation=sin(UV.x*81.+sin(UV.x*180.))+sin(UV.x*251.);
		c*=.90+.14*striation+.20*step(.83,fiber)+.06*sin(UV.y*410.);
	}
	ALBEDO=mix(c,vec3(1.,.96,.87),flash)+vec3(.9,.19,.04)*charge;
}
