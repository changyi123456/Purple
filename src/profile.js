// Short-lived visual fallback for a pair of upright, touching fingers.
// Compare the top, both outside edges, centre seam and wider knuckles.
// No fixed skin colour. Can only run after a spatially distinct pair of hands.
function scanSeal(data,w,h,guess,height,range){
 const intensity=(x,y)=>data[((Math.round(y)*w+Math.round(x))*4)+1];
 let best=null,top=.0;
 for(let s=Math.max(8,height*.54);s<Math.min(h*.36,height*1.67);s*=1.18){
  const step=Math.max(1,Math.floor(s*.078)),r=range;
  const xa=Math.ceil(Math.max(s*1.04,guess.x-r)),xb=Math.min(w-s*1.04-1,guess.x+r);
  const ya=Math.ceil(Math.max(s*.23,guess.y-r*1.24)),yb=Math.min(h-s*1.67-1,guess.y+r*1.24);
  for(let y=ya;y<=yb;y+=step)for(let x=xa;x<=xb;x+=step){
   const above=intensity(x,y-.125*s);
   const midTone=(intensity(x-s*.078,y+.14*s)+intensity(x+s*.078,y+.14*s))/2;
   if(Math.abs(above-midTone)<11)continue;
   for(const slope of [0,-.21,.21]){
    let conf=0,seam=0,agree=0;
    const sign=Math.sign(midTone-above);
    for(let j=0;j<7;j++){
     const v=.12+.205*j,xx=x+s*slope*v,yy=y+s*v;
     const a=j<4?.085:.276,b=j<4?.268+.046*v:.67;
     const il=intensity(xx-s*a,yy),ir=intensity(xx+s*a,yy);
     const l=sign*(il-intensity(xx-s*b,yy)),r=sign*(ir-intensity(xx+s*b,yy));
     const m=Math.min(l,r);
     if(m>6)agree++;
     conf+=clamp((m+3)/31);
     if(j<4)seam+=clamp((.5*(il+ir)-intensity(xx,yy))/17);
    }
    if(agree<6)continue;
    const score=conf/7+.064*seam-.085*Math.hypot(x-guess.x,y-guess.y)/range-.08*Math.abs(Math.log(s/height));
    if(score>top){best={x,y,s,score,seam};top=score}
   }
  }
 }
 return best;
}
function silhouette(){
 const c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true});
 let last=-Infinity,prev=null;
 function search(video,aspect,target,scale,time){
  if(time-last<85)return prev;
  last=time;
  const r=video.videoWidth/video.videoHeight,v=viewSize(aspect,r,true),h=152,w=Math.round(r*h);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h}
  g.setTransform(-1,0,0,1,w,0);g.drawImage(video,0,0,w,h);
  const pixels=g.getImageData(0,0,w,h).data;
  const fit=h/v.y;
  const p=scanSeal(pixels,w,h,{x:w/2+target.x*fit,y:h/2+target.y*fit},scale*fit,Math.min(.2,scale*1.12)*fit);
  prev=p&&{tip:{x:(p.x-w/2)/fit,y:(p.y-h/2)/fit},scale:p.s/fit,score:p.score,seam:p.seam};
  return prev;
 }
 search.clear=()=>{prev=null;last=-Infinity;g.clearRect(0,0,c.width,c.height)};
 return search;
}
