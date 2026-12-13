shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never;
uniform float strength = 1.;
void fragment(){
	vec2 p=UV*2.-1.;
	float s=dot(p,p)+sin(27.*p.x+cos(12.*p.y))*.04;
	ALBEDO=vec3(.056,.083,.077);
	ALPHA=strength*(.24*(1.-smoothstep(.0,.9,s))+.3*(1.-smoothstep(.035,.31,s)));
}
