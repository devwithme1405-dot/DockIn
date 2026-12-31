export const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c; layout(location=3) in vec2 t; layout(location=4) in vec4 inst;
uniform mat4 vp; uniform vec4 move; uniform vec3 paint; uniform int mode; uniform float grow;
out vec3 vn; out vec4 vc; out vec2 vt; out vec3 vp3; flat out float kind;
void main(){
  vec3 q=p; vec3 nn=n; vec4 cc=c;
  if(mode==1){ q=p*inst.z; float a=inst.w*6.28; float s=sin(a),k=cos(a); q.xz=mat2(k,s,-s,k)*q.xz; nn.xz=mat2(k,s,-s,k)*nn.xz; q.xz+=inst.xy; cc.a=c.a; vt=vec2(inst.w,p.y); }
  else if(mode==2){ q*=grow; float s=move.z,k=move.w; q.xz=mat2(k,s,-s,k)*q.xz+move.xy; nn.xz=mat2(k,s,-s,k)*nn.xz; if(c.r>.99&&c.g<.01&&c.b>.99) cc.rgb=paint; vt=t; }
  else vt=t;
  vn=nn; vc=cc; vp3=q; kind=floor(c.a*255.+.5);
  gl_Position=vp*vec4(q,1.);
}`;
export const FS = `#version 300 es
precision highp float;
in vec3 vn; in vec4 vc; in vec2 vt; in vec3 vp3; flat in float kind;
uniform float night,time,far; uniform vec3 fog,eye; uniform sampler2D tex; uniform int pass;
out vec4 o;
float h2(vec2 q){ return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5453); }
float rect(vec2 f,vec2 a,vec2 b,vec2 w){ vec2 s=smoothstep(a-w,a+w,f)*(1.-smoothstep(b-w,b+w,f)); return s.x*s.y; }
void main(){
  if(pass==1){ o=vec4(.09,.16,.30,mix(.23,.30,night)); return; }
  if(pass==2){ float g=vt.x*vt.x; o=vec4(vc.rgb*g*.62*night,1.); return; }
  if(pass==3){ float a=texture(tex,vt).a; o=vec4(vc.rgb*mix(vec3(1.),vec3(.62,.68,.86),night),a*.92); return; }
  vec3 N=normalize(vn); vec3 col=vc.rgb; float glow=0.;
  vec3 S=normalize(vec3(-.52,.84,.40));
  float d=dot(N,S);
  float l= kind==6. ? .74+.16*step(.05,d)+.16*step(.62,d) : .77+.29*clamp(d,0.,1.);
  if(kind==6.){ vec3 a=vec3(.33,.64,.29),b=vec3(.47,.74,.33),e=vec3(.24,.55,.36); col = vt.x<.45?a:(vt.x<.8?b:e); }
  if(kind==1.||kind==2.||kind==3.){
    vec2 w=fwidth(vt)*.75; vec2 f=fract(vt); vec2 id=floor(vt);
    vec2 a,b; if(kind==1.){a=vec2(.17,.26);b=vec2(.83,.78);} else if(kind==2.){a=vec2(.24,.30);b=vec2(.76,.80);} else {a=vec2(.05,.07);b=vec2(.95,.93);}
    float m=rect(f,a,b,w); float full=(b.x-a.x)*(b.y-a.y); float blur=smoothstep(.35,.9,max(w.x,w.y)); m=mix(m,full,blur);
    if(kind==2.){ float bal=(1.-smoothstep(.12-w.y,.12+w.y,f.y))*(1.-blur); col=mix(col,vec3(.98,.74,.42),bal*.85); }
    float r=h2(id+floor(vp3.xz*.02+.5)*7.);
    vec3 glass=mix(vec3(.36,.66,.86),vec3(.60,.83,.95),clamp(f.y+.15*r,0.,1.));
    if(kind!=3.) glass=mix(glass,vec3(.27,.50,.70),.25);
    float on=step(.42,r)*night; glow=m*on;
    col=mix(col,mix(glass,vec3(1.,.80,.42),on),m);
  }
  if(kind==5.){ float k=sin(vp3.x*1.3+time*1.4)+sin(vp3.z*1.7-time*1.1+vp3.x*.6); col=mix(col,vec3(.72,.93,1.),smoothstep(1.25,1.5,k)*.75); }
  if(kind==9.) glow=night;
  if(kind!=6. && N.y<.5) l*=mix(.84,1.,smoothstep(0.,7.,vp3.y));
  col*=mix(vec3(.80,.84,.97),vec3(1.),clamp((l-.77)/.22,0.,1.))*mix(l,1.,.45);
  vec3 dark=mix(col,vec3(dot(col,vec3(.3,.55,.15))),.38)*vec3(.31,.38,.62)+vec3(.012,.022,.06);
  col=mix(col,mix(dark,vec3(1.,.82,.46),glow),night);
  col=mix(col,fog,smoothstep(far*.55,far,distance(eye,vp3)));
  o=vec4(col,1.);
}`;
