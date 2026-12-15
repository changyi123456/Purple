const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(l,x)),mix=(x,y,t)=>x+(y-x)*t;
const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mixPoint=(a,b,t)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)});
const mid=(a,b)=>mixPoint(a,b,.5);
const FLIGHT=1.5, SHOT_END=4;
// Preserve the approach and the pressure front if a video frame stalls.
function skipDelay(age,delta){
 const limit=age<FLIGHT*1000-390?117:age<FLIGHT*1000+440?78:175;
 return Math.max(0,delta-limit);
}
// Camera-space radius grows as inverse distance. Approach size is driven
// by the frame as the sphere reaches the viewer, independent of hand size.
function projection(shot,power,origin,tip,base,aspect,calm){
 const t=clamp(shot/FLIGHT);
 const handoff=smooth(0,.17,t);
 const emerge=smooth(.02,.36,t);
 const f=t/(3.85-2.85*t);
 const toLens=clamp(.68*smooth(.04,1,t)+.32*f);
 const target={x:clamp(tip.x,-.46*aspect,.46*aspect),y:clamp(tip.y,-.41,.41)};
 const center=mixPoint(mixPoint(origin,target,handoff),{x:0,y:-.012},toLens);
 center.y-=.027*Math.sin(Math.PI*clamp((t-.12)/.88))*(calm?.4:1);
 const frame=Math.min(1,aspect),end=(.40+.33*frame+.084*Math.max(0,aspect-1))*(.89+.11*power);
 const start=Math.max(base,(.082+.056*power)*frame);
 const radius=mix(mix(base,start,emerge),end,f);
 return {center,radius,streak:mixPoint(origin,target,smooth(.11,.38,t))};
}
const shaderCommon=`#version 300 es
precision highp float;
precision highp sampler3D;
uniform vec2 R;
uniform vec3 L,B;
uniform vec2 C;
uniform vec4 view;
uniform sampler2D photo;
uniform sampler3D curl;
uniform float time,merge,shot,unit,soft,live,power,orb;
uniform vec2 origin;
const float flight=${FLIGHT.toFixed(4)};
const vec3 blue=vec3(.035,.45,1.35), red=vec3(1.35,.12,.075), violet=vec3(.61,.185,1.24);
float sat(float x){return clamp(x,0.,1.);}
float gauss(float x){return exp(-x*x);}
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 n3(vec3 p){return textureLod(curl,p,0.).xyz-.5;}
float bend(float x,float side,float t){
 float f=1.-exp(-x*6.);
 return -f*(.127+.047*sin(10.*x+t*.82+side*2.)+.027*sin(x*17.-t*.57+side));
}
`;
const fluidFS=shaderCommon+`
out vec4 color;
// Fine filaments are the folds of a warped, advected 3-D density field.
vec3 plume(vec2 point, float side,float k, vec3 hue, inout vec2 refractUV){
 float x=point.x*side;
 if(x<-.24||x>1.32||point.y<-.58||point.y>.28||k<.004)return vec3(0.);
 float xx=max(0.,x),t=time+side*1.5;
 float width=.012+.079*(1.-exp(-xx*4.6));
 float y=point.y-bend(xx,side,t);
 float fade=(1.-smoothstep(.81,1.32,x))*smoothstep(-.064,.012,x);
 float flow=(side<0.||merge>.12)?1.:-1.;
 vec3 adv=vec3(x*1.27+t*.245*flow,y*2.8,t*.064+side*.25);
 vec3 w=n3(adv);
 vec2 q=vec2(x,y)+w.xy*width*1.68;
 q.y+=.53*width*sin(x*11.+t*1.8*flow+side);
 float env=gauss(q.y/(2.65*width))*fade;
 float density=0.,filament=0.;
 if(env>.002){
  for(int i=0;i<4;i++){
   float z=(float(i)-1.5)*.55;
   vec3 p=vec3(q.x*1.71+time*.41*flow,q.y*5.,z*.19+t*.066);
   vec3 l=n3(p+w*.72);
   vec3 s=n3(p*2.76+l*.55+w*.73);
   float fine=n3(p*6.7+s*.65).z;
   float h=q.y/width+z*.32+1.72*l.x+.59*s.y+.21*fine;
   float a=abs(h+.56*sin(p.x*3.2+z+t*.7+side));
   float f=exp(-1.3*abs(z))*(.7+l.z+.54*s.z)*env;
   density+=f*(.8*exp(-a*4.8)+.4*exp(-a*1.35));
   filament+=f*exp(-a*18.)*(1.+s.x);
  }
 }
 float d=length(point);
 float near=.025/(d+.025)*exp(-d*8.)*(1.-.69*merge);
 float light=(.052*env+.55*density+.69*filament+near)*k;
 refractUV+=(w.xy*env*.019+point*near*.11)*k;
 hue=mix(hue,violet,merge*(1.-smoothstep(.016,.37,xx))*.93);
 return hue*light+vec3(.38,.48,.6)*k*(filament*.55+near*near);
}
vec3 vortex(vec2 g,float power,inout vec2 shift){
 float r=length(g);
 if(power<=.001||r>.65)return vec3(0.);
 float t=time;
 vec2 v=rot(.54*t-3.1*log(1.+r*21.))*g;
 vec3 a=n3(vec3(v*3.,t*.17));
 vec3 b=n3(vec3(v*6.+a.xy*.57,t*.13));
 vec3 c=n3(vec3(v*14.+b.xy*.49,t*.28));
 float tuft=abs(v.x*.79+v.y*.21+(.037+r*.36)*(a.y+.77*b.y+.3*c.z));
 float fleck=(.72+a.x+b.y*.72+c.x*.51);
 float w=exp(-7.*r);
 float light=(.69*exp(-tuft*90.)+.47*exp(-tuft*245.))*fleck*w;
 float bloom=.021/(r+.018)*w;
 shift+=power*(a.xy*.028+g*.15)*w;
 return power*(violet*(1.62*light+bloom*.81)+vec3(1.,.79,.99)*(gauss(r*107.)+light*.38+bloom*bloom*.5));
}
// The sphere is a rotating, self-absorbing volume. Its boundary is displaced
// by the same turbulence as the two inlet streams.
vec3 core(vec2 uv,float r,float amount,inout float opacity,inout vec2 warp){
 if(r<.002||amount<.006)return vec3(0.);
 vec2 g=uv/r;
 float d=length(g);
 if(d>2.95)return vec3(0.);
 float t=time*1.28+power*.62;
 vec3 fog=n3(vec3(g*.63,t*.22));
 float surface=d+.19*fog.x+.032*fog.y;
 float shell=exp(-abs(surface-1.)*12.);
 vec3 c=vec3(.33,.038,.92)*(.47*shell+.33*exp(-abs(d-.88)*2.4));
 if(d<1.34){
  float energy=0.,opacitySum=0.;
  for(int i=0;i<9;i++){
   float z=-1.04+.26*float(i);
   vec3 p=vec3(g,z);
   float rr=length(p);
   p.xy=rot(.7*t+rr*3.8+z*1.8)*p.xy;
   p.yz=rot(.4*t)*p.yz;
   vec3 a=n3(p*.58+vec3(.14*t,0.,0.));
   vec3 b=n3(p*1.14+a*.59+.32*fog+vec3(0.,.095*t,0.));
   vec3 f=n3(p*2.21+b*.41+a*.61);
   float air=1.-smoothstep(.77,1.065,rr+.22*a.x+.12*b.z+.09*fog.x);
   float fil=abs(.26*p.y+.37*a.x+.45*b.y+.15*f.z);
   float powerDensity=.13+.68*exp(-19.*fil)+.44*exp(-60.*fil);
   float density=air*(.61+.71*a.z+.48*b.z);
   energy+=powerDensity*density*(.57+.43*rr);
   opacitySum+=density;
  }
  float rim=gauss((surface-.91)/.092);
  float lum=max(0.,energy*.39+.18*rim);
  float center=exp(-max(0.,d+.08*fog.z)*3.8);
  opacity=amount*sat(opacitySum*.47+rim*.32);
  c+=vec3(.26,.011,.64)*sat(opacitySum*.7)+vec3(.56,.21,.94)*lum+
     vec3(.63,.48,.75)*(lum*lum*.42+center*1.22)+vec3(.48,.21,.61)*rim*(.58+fog.y);
 }
 warp+=amount*r*(fog.xy*.076+g*.032)*shell;
 return c*amount;
}
/* IMPACT_GLSL */
void main(){
 vec2 p=(vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)-.5*R)/R.y;
 vec2 uv=p/view.xy+.5;
 vec2 shift=vec2(0.);
 float age=shot-flight;
 float blast=shot<0.?0.:1.-smoothstep(.30,2.35,age);
 float push=smoothstep(.0,flight,shot)*(1.-smoothstep(.0,.39,age));
 float approach=smoothstep(.08,1.08,shot)*(1.-smoothstep(.0,.12,age));
 float pulse=age<0.?0.:exp(-5.7*age);
 float motion=soft>.5?1.:.0;
 vec2 shake=vec2(sin(age*74.+.37)+.5*sin(age*53.),sin(age*91.-.91)+.6*cos(age*61.))*pulse;
 p+=motion*shake*.006;
 vec2 rel=(p-C)/unit;
 float radius=length(rel);
 vec3 field=plume((p-L.xy)/unit,-1.,L.z,blue,shift)+plume((p-B.xy)/unit,1.,B.z,red,shift);
 float opacity=0.;
 float body=shot>=0.?1.-smoothstep(.0,.128,age):merge;
 field+=vortex(rel,.36*body,shift);
 vec3 sphere=core(rel,orb,body,opacity,shift);
 field+=mix(sphere,sphere*vec3(.66,.60,.94),approach);
 if(approach>.0)field+=corona(rel/max(.004,orb),push,approach,shift);
 // Narrow wake behind the projectile, along the launch direction.
 if(shot>0.&&shot<.66){
  vec2 launch=(p-origin)/unit,axis=(C-origin)/unit;
  float u=clamp(dot(launch,axis)/max(.0001,dot(axis,axis)),0.,1.);
  float width=.009+.042*u;
  float d=length(launch-axis*u);
  vec3 gas=n3(vec3(launch*5.,time));
  field+=violet*(.71+gas.y)*gauss(d/width)*u*(1.-smoothstep(.47,.72,shot));
 }
 field+=burst(rel,age,power,opacity,shift);
 float protect=1.-.71*max(exp(-length(p-L.xy)/(.18*unit)),exp(-length(p-B.xy)/(.18*unit)));
 vec2 dir=p-C;
 float speed=push*.036+pulse*.066;
 vec2 tex=uv+(shift*unit*soft*protect+motion*(shake*.012+dir*speed))/view.xy;
 if(live>.5)tex.x=1.-tex.x;
 vec3 base=texture(photo,clamp(tex,.001,.999)).rgb;
 if(speed>.001&&motion>.0){
  vec2 delta=dir*vec2(live>.5?-1.:1.,1.)*speed/view.xy;
  base=(base+texture(photo,tex-delta*.55).rgb+texture(photo,tex-delta*1.16).rgb+
    texture(photo,tex-delta*1.9).rgb+texture(photo,tex-delta*2.7).rgb)*.20;
 }
 
 if(live<.5){
  base=pow(base,vec3(1.17)) * vec3(.81,.88,.99);
  base*=.98-.46*smoothstep(.26,.62,length(uv-.5));
 }else{
  float amt=max(max(L.z,B.z),blast);
  base*=1.-amt*(.07+.21*smoothstep(.22,.75,length(p)));
 }
 // Light wrap: coloured contact light responds to the underlying image gradients.
 vec2 dy=vec2(0.,.004)/view.xy;
 vec3 diff=abs(texture(photo,tex-dy).rgb-texture(photo,tex+dy).rgb);
 float rim=.081+min(.94,length(diff)*2.25);
 // Only the unobstructed edges of the scene should catch the flare.
 rim*=1.-max(approach*(1.-smoothstep(.76,1.02,radius/max(.01,orb))),blast*opacity);
 rim*=1.-.69*blast;
 float dl=length(p-L.xy)/unit, dr=length(p-B.xy)/unit;
 vec3 reflection=blue*exp(-dl*7.)*L.z+red*exp(-dr*7.)*B.z+violet*exp(-radius*7.)*merge;
 float dim=power*.15*merge+(.18+.13*power)*blast+.31*push;
 reflection+=vec3(.52,.19,1.)*push*(.43+.57*exp(-radius*1.5))+vec3(.92,.73,1.)*pulse;
 opacity=max(opacity,approach*(1.-smoothstep(.82,1.01,radius/max(.01,orb))));
 base*=1.-opacity*mix(.64,1.,soft);
 base*=1.-dim*soft;
 reflection+=violet*(.29+power)*exp(-radius*3.82)*(merge+.61*blast);
 float whiteout=pulse*.46;
 field*=1.-whiteout;
 vec3 col=base+(field+reflection*rim*(1.-.57*merge))*(.40+.60*soft);
 col=1.-(1.-min(col,.78))*exp(-max(col-.78,vec3(0.))*3.25);
 if(view.y<.999){
  float a=smoothstep(.29,.501,abs(uv.y-.5));
  vec3 dusk=mix(vec3(.018,.033,.059),vec3(.095,.158,.25),smoothstep(-.16,.34,-p.y));
  dusk+=vec3(.073,.086,.095)*n3(vec3(p*1.8,time*.009)).y;
  col=mix(col,dusk+field*.44,a*(1.-blast));
 }
 if(R.x/R.y>view.x+.001)col*=1.-smoothstep(.36,.503,abs(uv.x-.5))*(1.-blast);
 color=vec4(col,1.);
}`;

const moteVS=shaderCommon+`
out vec4 tint;
out vec3 streak;
float rnd(uint x){x^=x>>16u;x*=0x7feb352du;x^=x>>15u;x*=0x846ca68bu;x^=x>>16u;return float(x)/4294967296.;}
void main(){
 uint id=uint(gl_VertexID);
 float a=rnd(id+2231u),b=rnd(id+57193u),c=rnd(id+692u),d=rnd(id+37u),e=rnd(id+89073u);
 float theta=a*6.283185;streak=vec3(1.,0.,1.);
 vec2 path;vec3 hue;float alpha,depth;
 if(id%4u!=0u&&shot<.15){
  float side=b<.5?-1.:1.;
  vec3 hand=side<0.?L:B;
  float t=time+side*1.5;
  float flow=(side<0.||merge>.12)?1.:-1.;
  float life=fract(c-t*(.14+.19*e)*flow);
  float x=life*1.21;
  float r=(.021+.25*sqrt(x))*pow(d,1.8);
  theta+=t*(1.+a)+x*9.;
  float y=bend(x,side,t)+r*sin(theta);
  vec3 turbulence=n3(vec3(x*1.27+t*.245*flow,(y-bend(x,side,t))*2.8,t*.064+side*.25));
  depth=r*cos(theta);
  path=hand.xy+unit*(vec2(side*x,y)-turbulence.xy*(.018+.105*sqrt(x)))/(1.+depth*.77);
  alpha=hand.z*smoothstep(.0,.065,life)*(1.-smoothstep(.6,1.,life));
  hue=mix(mix(side<0.?blue:red,violet,merge*(1.-smoothstep(.02,.38,x))),vec3(1.,.91,.9),.32*e);
 }else if(shot>=.0&&shot<flight){
  // Project a shell of windborne points with different depths. Fragments
  // that pass close to the viewer leave longer radial exposure trails.
  float u=shot/flight;
  float depth0=.76+b*1.66;
  float z=depth0-.88*u;
  float spin=log(max(.05,z))*1.16+shot*(.47+.57*d);
  vec2 axis=vec2(cos(theta+spin),sin(theta+spin));
  float q=max(.065,z);
  float leading=orb*unit*(.94+.22*c);
  float r=leading+(.04+.54*d*d)/q-.045;
  depth=.13*(z-1.);
  path=C+axis*r;
  float energy=.22+.78*smoothstep(.07,.85,u);
  alpha=smoothstep(.0,.24,shot)*(.025+.63*pow(c,4.))*energy*smoothstep(.00,.12,z);
  hue=mix(vec3(.32,.105,1.),vec3(.96,.78,1.),e);
  if(d>.80&&c>.55){
   streak=vec3(axis,mix(2.,19.,sat(.07+.75*u*u+.12/q)));
   alpha*=1.85;
  }
 }else if(shot>=flight){
  // Successive clumps of material shear off, keeping hot sparks visible
  // after the main pressure front has passed through the camera.
  float spawn=.045+pow(rnd(id+773u),1.9)*.61;
  float t=max(.0,shot-flight-spawn);
  float z=2.*b-1.;
  vec3 dir=vec3(sqrt(1.-z*z)*vec2(cos(theta),sin(theta)),z);
  float drag=1.-exp(-2.42*t);
  float size=.11+1.36*pow(e,1.9);
  float speed=size*(.82+.18*power);
  vec3 v=dir*(.105+.28*c+drag*speed);
  v.y+=t*t*(.042+.116*d);
  vec3 dv=dir*(speed*2.42*(1.-drag));
  dv.y+=2.*t*(.042+.116*d);
  depth=v.z;
  float distance=max(.095,1.+depth);
  path=C+v.xy/distance;
  vec2 velocity=(dv.xy*distance-v.xy*dv.z)/(distance*distance);
  alpha=smoothstep(.0,.046,t)*(1.-smoothstep(.21+c*.37,.73+1.06*c,t))*(.17+1.56*d*d);
  hue=mix(vec3(.52,.14,1.17),vec3(1.,.83,1.),smoothstep(.17,.94,d));
  hue=mix(hue,vec3(1.,.49,.19),smoothstep(.67,.79,c));
  if(d>.875){
   alpha*=2.3;
   hue=mix(vec3(.75,.53,1.15),vec3(1.16,.78,.43),smoothstep(.32,.6,c));
  }
  if(d>.73&&e>.31){
   float rate=max(length(velocity),.0001);
   streak=vec3(velocity/rate,1.+min(20.,7.1*rate)*smoothstep(.0,.055,t));
   alpha*=1.72;
  }
 }else{
  float age=fract(c-time*(.157+.16*e));
  float r=orb*(.86+.18*d)+.42*age*age;
  theta+=3.24*log(.04+r)+time*(.72+d*1.28);
  depth=.21*(b-.5);
  alpha=merge*(1.-smoothstep(.27,.96,age));
  path=C+unit*r*vec2(cos(theta),sin(theta))/max(.12,1.+depth);
  hue=mix(violet,vec3(1.,.86,1.),b*.64);
 }
 float blur=smoothstep(.078,.32,abs(depth));
 float size=1.25+3.95*pow(e,7.)+blur*10.;
 float lit=(.075+.81*pow(e,4.))*(.67+.33*sin(6.*time+31.*c));
 if(shot>flight&&d>.79)lit+=.36*(.7+.30*sin(13.*time+31.*e));
 gl_Position=vec4(path*vec2(2.*R.y/R.x,-2.),0.,1.);
 if(streak.z>1.)size=clamp((1.68+2.6*d)*streak.z,2.,57.);
 gl_PointSize=max(1.15,size*R.y/815.*sqrt(unit));
 tint=vec4(hue,alpha*lit*(1.-(streak.z>1.?.54:.83)*blur)*soft);
}`;
const moteFS=`#version 300 es
precision highp float;
in vec4 tint;
in vec3 streak;
out vec4 color;
void main(){
 vec2 p=gl_PointCoord*2.-1.;
 p=vec2(dot(streak.xy,p),dot(vec2(-streak.y,streak.x),p)*streak.z);
 float f=dot(p,p);
 color=vec4(tint.rgb*tint.a*max(0.,exp(-3.56*f)-.031),1.);
}`;
const fullVS=`#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}`;
function viewSize(aspect,r,live=false,pair=false){
 const height=live?Math.min(Math.max(1,aspect/r),aspect/(r*.70)):Math.min(Math.max(1,aspect/r),aspect/(r*(pair?.334:.728)),1.36);
 return {x:height*r,y:height};
}
function createScene(canvas,noise){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true});
 if(!gl)throw Error('WebGL2');
 function shader(type,src){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  return s;
 }
 function make(v,f){
  const p=gl.createProgram();
  gl.attachShader(p,shader(gl.VERTEX_SHADER,v));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,f));
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  gl.useProgram(p);
  const u={};for(const key of 'R L B C view photo curl time merge shot unit soft live power orb origin'.split(' '))u[key]=gl.getUniformLocation(p,key);
  gl.uniform1i(u.photo,0);gl.uniform1i(u.curl,1);
  return {p,u};
 }
 const f=make(fullVS,fluidFS),m=make(moteVS,moteFS);
 function tex(type,wrap){
  const x=gl.createTexture();gl.bindTexture(type,x);
  gl.texParameteri(type,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(type,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(type,key,wrap);
  return x;
 }
 gl.activeTexture(gl.TEXTURE1);tex(gl.TEXTURE_3D,gl.REPEAT);
 gl.texImage3D(gl.TEXTURE_3D,0,gl.RGB8,64,64,64,0,gl.RGB,gl.UNSIGNED_BYTE,noise);
 gl.activeTexture(gl.TEXTURE0);tex(gl.TEXTURE_2D,gl.CLAMP_TO_EDGE);
 let prev,prevTime;
 return state=>{
  const {width:w,height:h}=canvas;
  const {a,b,focus,shot,charge,close,image,time,live,calm,quality=1}=state;
  const v=viewSize(w/h,live?image.videoWidth/image.videoHeight:image.width/image.height,live,state.pair);
  const power=state.power??charge;
  const scale=state.sealScale||.5*(a.scale+b.scale);
  const handScale=live?clamp(scale*5.5,.66,1.1)*Math.min(1,v.y*1.7):(shot>=0?viewSize(w/h,image.width/image.height,false,true).y:v.y);
  const s=mix(handScale,1,smooth(0,.62,shot));
  const fade=shot>=0?1-smooth(0,.24,shot):1;
  const merge=(state.holding?clamp(.52+charge*2.2):clamp(.34*close))*fade;
  const radius=(.015+.121*power)*Math.min(1,w/h/(handScale*.6));
  const origin={x:focus.x,y:clamp(focus.y-(.038+.77*radius)*handScale,-.48+radius*handScale,.42)};
  const path=projection(shot,power,origin,state.launch||origin,radius*handScale,w/h,calm);
  const {center,streak}=path,orb=path.radius/s;
  if(prev!==image||live&&prevTime!==image.currentTime){
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
   prev=image;prevTime=image.currentTime;
  }
  function use({p,u}){
   gl.useProgram(p);
   gl.uniform2f(u.R,w,h);gl.uniform4f(u.view,v.x,v.y,0,0);
   gl.uniform2f(u.C,center.x,center.y);
   gl.uniform2f(u.origin,streak.x,streak.y);gl.uniform1f(u.orb,orb);gl.uniform1f(u.power,power);
   for(const [key,hand,side] of [[u.L,a,-1],[u.B,b,1]]){
    gl.uniform3f(key,mix(hand.tip.x,origin.x+side*radius*.73*s,merge),mix(hand.tip.y-s*.022,origin.y,merge),hand.level*fade*(1-.36*merge*power));
   }
   gl.uniform1f(u.live,+live);gl.uniform1f(u.time,time*(calm?.36:1));gl.uniform1f(u.merge,merge);
   gl.uniform1f(u.shot,shot);gl.uniform1f(u.soft,calm?.28:1);gl.uniform1f(u.unit,s);
  }
  gl.viewport(0,0,w,h);gl.disable(gl.BLEND);use(f);gl.drawArrays(gl.TRIANGLES,0,3);
  use(m);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.drawArrays(gl.POINTS,0,Math.round((calm?5700:21200)*quality));
 };
}
