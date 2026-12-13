shader_type spatial;
render_mode unshaded, cull_disabled;
uniform sampler2D linen : source_color;
uniform bool hero;
uniform float wash;
uniform float flash;
uniform float fade;
uniform float charge;

void fragment() {
	vec3 dye = texture(linen,UV).rgb;
	float value = dot(dye,vec3(.32,.54,.14));
	float y = UV2.y;
	float x = UV2.x;
	float d = dot(NORMAL,normalize(vec3(-.5,.78,.42)));
	float shade = smoothstep(-.38,.03,d)*.37+smoothstep(.08,.17,d)*.39+smoothstep(.48,.8,d)*.24;
	float edge = smoothstep(.085,.36,abs(dot(NORMAL,VIEW)));
	vec3 soot = vec3(.04,.062,.069);
	vec3 c = mix(soot,vec3(.415,.439,.416)+wash,(.28+.72*shade)*smoothstep(.047,.41,value));
	if(hero){
		float white = smoothstep(.37,.43,y)*(1.-smoothstep(.78,.815,y))*(1.-smoothstep(.24,.29,x));
		white *= 1.-smoothstep(.513,.526,y)*(1.-smoothstep(.576,.585,y));
		vec3 silk = mix(vec3(.18,.26,.255),vec3(1.,.993,.94),clamp(shade*.67+value*1.38-.018,0.,1.));
		c = mix(c, silk,white);
	}
	if (y>.80 && y<.911 && dye.r>dye.b*1.34 && x<.09) {
		c=mix(soot,vec3(.94,.83,.68),(.35+.65*shade)*smoothstep(.09,.54,value));
		if(!hero && y<.87) c=soot+shade*.067;
	}
	if(!hero && dye.r>dye.g*1.7 && y>.88) c=vec3(.5,.102,.056)*(.46+shade*.65);
	c=mix(soot,c,edge);
	c+=vec3(.41,.085,.023)*charge*pow(1.0-edge*.76,1.2);
	ALBEDO=mix(c,vec3(1.,.963,.83),flash);
	if(fade>0. && fract(sin(dot(floor(UV*370.),vec2(13.27,7.76)))*3127.92)<fade) discard;
}
