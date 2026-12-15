// Turbulent ionized surface riding in front of the approaching volume.
vec3 corona(vec2 g,float u,float strength,inout vec2 shift){
 float r=length(g);
 if(r>2.7||strength<.001)return vec3(0.);
 vec2 dir=g/max(.003,r);
 float t=shot*mix(.48,1.,soft);
 float z=sqrt(max(.0,1.-min(1.,r*r)));
 vec3 point=vec3(rot(.51*t-1.12*z)*g,z-t*.49);
 vec3 sw=n3(point*.67);
 vec3 mid=n3(point*1.73+sw*.69);
 vec3 fine=n3(point*4.12+mid*.68+sw*.51);
 float fold=r+.14*sw.y+.057*mid.z+.027*fine.x;
 float envelope=exp(-abs(fold-.976)*8.);
 float luma=abs(.45*sw.z+.32*mid.x+.18*fine.y+.032*sin(8.*r-4.*t));
 float arcs=exp(-luma*38.)+.86*exp(-luma*136.);
 float skin=exp(-abs(fold-.966)*53.);
 float swell=exp(-abs(r-1.23-.16*sw.y)*5.4);
 vec3 w=n3(vec3(dir*3.8,r*.47-1.74*t));
 vec3 wisps=n3(vec3(dir*9.6+.47*w.xy,r*.57-1.47*t));
 float rays=max(0.,w.z+.60*wisps.x+.16);
 float wind=swell*rays*rays;
 float glare=gauss(r/.295);
 shift+=strength*(dir*(envelope*.031-swell*.018)+sw.xy*swell*.043);
 vec3 light=vec3(.14,.08,.61)*(swell*.50+3.1*wind)+
   vec3(.68,.28,1.1)*(envelope*.36+.43*skin+wind*1.3)+
   vec3(.88,.66,1.)*(arcs*(.57*envelope+.15*glare)+.21*skin+glare*(.49+.22*u));
 return strength*light;
}
// Impact: an expanding compression front, followed by the turbulent ejecta.
// Sample the cloud along the view ray so near and far folds move independently.
vec3 burst(vec2 g,float t,float weight,inout float opacity,inout vec2 shift){
 if(t<0.||t>2.49)return vec3(0.);
 float radius=length(g);
 vec2 dir=g/max(radius,.001);
 float drive=.86+.14*weight;
 float span=drive*(.21+.77*(1.-exp(-3.45*t)));
 float wave=.145+1.56*(1.-exp(-2.56*t));
 float heat=exp(-3.76*t);
 float flash=exp(-10.6*t)*(.05+.95*gauss(radius/.55));
 vec2 q=(g+vec2(0.,.13*t*t))/span;
 vec3 w=n3(vec3(q*.85,t*.52));
 float front=radius-wave-.044*w.z;
 float shock=gauss(front/(.029+.065*t))*exp(-1.86*t);
 float shell=exp(-abs(front)*14.)*exp(-2.07*t);
 float wake=gauss((front+.095)/(.050+.084*t))*exp(-2.8*t);
 shift+=drive*(dir*(shock*.071-wake*.044)+w.xy*heat*.034);
 vec3 glow=vec3(.6,.32,1.2)*(.73*shock+.32*shell+.24*heat)+
   vec3(1.,.94,1.)*(flash*1.34+shock*.46);
 // Thin tongues radiate out of the blast, then break into drifting dust.
 vec3 rays=n3(vec3(dir*4.3+q*.15,t*.68));
 vec3 fine=n3(vec3(dir*13.+rays.xy*.33,radius*.64-t*1.8));
 float star=pow(max(.0,.41+rays.x+.62*fine.y),3.);
 glow+=vec3(.64,.39,1.)*star*(.6+heat)*gauss(radius/(.46+span))*exp(-3.68*t);
 if(length(q)<1.85){
  float billow=0.,density=0.,hot=0.;
  for(int i=0;i<6;i++){
   vec3 p=vec3(q,(float(i)-2.5)*.38);
   vec3 n=n3(p*.89+w*.53+vec3(.0,t*.29,t*.16));
   vec3 m=n3(p*2.17+n*.76+w*.78+vec3(.086*t,t*.22,0.));
   float d=length(p)+n.x*.43+m.y*.24+w.z*.58+.14*rays.z;
   float matter=(1.-smoothstep(.79,1.12,d))*max(.0,.52+n.z+m.x*.64);
   float flame=exp(-abs(d-.81)*5.)*(.72+.59*n.y);
   density+=matter;
   billow+=matter*flame+flame*.20;
   hot+=exp(-abs(d-.93)*14.)*(.42+m.z);
  }
  float ash=(1.-smoothstep(.58,2.27,t))*sat(density*.62);
  float cavity=smoothstep(.32,1.6,t)*gauss(length(q)*1.32);
  ash*=1.-cavity;
  opacity=max(opacity,ash*.96);
  float bright=billow*(.40*exp(-1.82*t)+.80*heat);
  glow+=vec3(.081,.054,.146)*ash+vec3(.67,.17,1.1)*bright+
    vec3(.6,.39,1.15)*hot*exp(-2.09*t)+
    vec3(1.,.81,.58)*(heat*(.24*density+.43*bright*bright)+max(0.,.56-radius)*exp(-2.53*t));
 }
 return glow*drive*(1.-smoothstep(1.85,2.46,t));
}
