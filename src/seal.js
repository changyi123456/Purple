// Mirror the projected landmarks exactly once. All distances use frame height.
function tipPose(lm,category,w,h,vw,vh){
 const fit=viewSize(w/h,vw/vh,true).y/vh;
 const joints=lm.map(p=>({x:(.5-p.x)*vw*fit,y:(p.y-.5)*vh*fit}));
 const d=(a,b)=>dist(joints[a],joints[b]);
 const scale=Math.max(d(5,17),.82*d(0,9),.71*d(0,5),.001);
 function extension(i){
  const straight=d(i,i+3)/(d(i,i+1)+d(i+1,i+2)+d(i+2,i+3)+1e-6);
  const reach=(d(0,i+3)-d(0,i+1))/scale,len=d(i,i+3)/scale;
  return .41*smooth(.65,.935,straight)+.37*smooth(-.04,.27,reach)+.22*smooth(.26,.68,len);
 }
 const [ix,m,r,p]=[5,9,13,17].map(extension);
 const tip=joints[8],wrist=joints[0],base=mid(wrist,joints[9]),index=joints[5];
 const up=(index.y-tip.y)/Math.max(d(5,8),.001);
 const visible=Math.abs(tip.x)<w/h*.5+.025&&Math.abs(tip.y)<.53&&scale>.026;
 const open=[ix,m,r,p].filter(x=>x>.68).length>=3&&d(8,20)>.74*scale&&
  Math.abs(base.x)<w/h*.5+.012&&Math.abs(base.y)<.505;
 const paired=m>.61&&d(8,12)<scale*.48;
 // In a frontal view the index can project to only a few pixels.
 // Compare depth to the local knuckle instead of using absolute camera z.
 const z=i=>(lm[i].z||0)*vw*fit;
 const depth=(z(5)-z(8))/scale,depthEnd=(z(6)-z(8))/scale;
 const span=Math.hypot(d(5,8)/scale,depth);
 const thumbUp=(joints[2].y-joints[4].y)>.30*scale&&index.y-joints[4].y>.21*scale&&d(4,5)>.44*scale;
 const curled=m<.72&&r<.74&&p<.76;
 const front=depth>.23&&depthEnd>.085&&depth>.33*span&&span>.47&&
    d(5,8)<1.07*scale&&joints[4].y<tip.y-.21*scale;
 const aim=visible&&thumbUp&&curled&&!open&&front&&
    (ix>.43||depth>.45)&&(z(12)-z(8))>.048*scale;
 // The thumb and index are often foreshortened at the end of the turn.
 // Accept an oblique L shape with weak z, but never an upright seal or an open palm.
 const raised=joints[2].y-joints[4].y>.18*scale&&index.y-joints[4].y>.11*scale&&
    tip.y-joints[4].y>.12*scale&&d(4,5)>.29*scale;
 const turn=visible&&!open&&!paired&&raised&&m<.79&&r<.80&&p<.83&&
    ((depth>.19&&depthEnd>.045&&span>.39&&d(5,8)<.96*scale&&
      (z(12)-z(8))>-.025*scale&&(ix>.30||depth>.39))||
     (ix>.66&&up<.55&&up>-.78&&Math.abs(tip.x-index.x)>.42*scale));
 const point=visible&&ix>.55&&m<.79&&r<.81&&p<.84&&!aim&&!open;
 const upright=visible&&ix>.48&&up>.46&&!open&&!aim&&r<.86&&p<.88;
 const together=upright&&(m<.84||paired);
 const narrow=d(5,17)<.70*scale&&Math.abs(wrist.x-tip.x)<.92*scale;
 const side=category?.score>.74?+(category.categoryName==='Left'):+(base.x>0);
 return {tip,base,point,scale,side,wrist,index,up,upright,together,narrow,paired,open,aim,turn};
}
const CHARGE_MS=2250, READY_MS=300, LOCK_MS=8000;
function dualSeal(){
 let hands,last,dualAt,center,expected,realScale,lastJoined,everInside,mode,startedAt,releaseAt,releaseType,
  shotAt,power,shotScale,armAt,preCount,lastAgree,lastPrev,launch,activationAt,lastRelease,assistedStart;
 function disarm(){
  mode='find';expected=null;armAt=activationAt=releaseAt=null;startedAt=null;
  lastJoined=dualAt=everInside=lastAgree=lastPrev=lastRelease=-1e6;preCount=0;launch=null;releaseType='';assistedStart=false;
  for(const h of hands)h.signAt=-1e6;
 }
 function reset(){
  hands=[0,1].map(i=>({tip:{x:i?.32:-.32,y:0},level:0,scale:.17,base:null,seen:-1e6,pointAt:-1e6,since:null}));
  last=shotAt=-1e6;center={x:0,y:-.07};realScale=shotScale=.18;power=0;disarm();
 }
 reset();
 // Once two hands have sealed, time drives the orb, not the number of
 // successful landmark detections. Tracking only moves or renews the lock.
 function begin(t,focus,manual=false){
  if(mode!=='find')return false;
  mode='hold';startedAt=lastJoined=t;assistedStart=manual;center=expected={...focus};
  return true;
 }
 function assist(t){
  return begin(t,t-dualAt<3200&&expected?expected:{x:0,y:-.05},true);
 }
 function fire(t,type='button',tip){
  if(mode!=='hold'||t-startedAt<READY_MS||t-lastJoined>LOCK_MS)return false;
  launch=tip?{...tip}:null;releaseType=type;
  mode='shot';shotAt=t;power=clamp((t-startedAt)/CHARGE_MS);shotScale=realScale;
  return true;
 }
 function step(input,t,locate,allowPull=false){
  const dt=Math.max(0,t-last);
  if(mode==='shot'&&t>shotAt)shotAt+=skipDelay(Math.max(0,last-shotAt),t-Math.max(last,shotAt));
  last=t;
  if((mode==='find'&&dt>1100)||(mode==='hold'&&t-lastJoined>LOCK_MS)||
     (mode==='shot'&&t-shotAt>=SHOT_END*1000))disarm();
  const poses=input.slice(0,2).sort((p,q)=>p.base.x-q.base.x),[a,b]=hands;
  let match=[null,null];
  if(poses.length===2)match=poses;
  else if(poses.length){
   const p=poses[0],cost=(h,i)=>t-h.seen<440?dist(h.base,p.base)+.049*(i!==p.side):.13+.1*(i!==p.side);
   match[cost(a,0)<cost(b,1)?0:1]=p;
  }
  const two=poses.length===2;
  const scale=two?clamp((match[0].scale+match[1].scale)*.5,.047,.37):realScale;
  const gap=two?dist(match[0].tip,match[1].tip)/scale:Infinity;
  const bases=two?dist(match[0].base,match[1].base)/scale:0;
  const wrists=two?dist(match[0].wrist,match[1].wrist)/scale:0;
  const distinct=two&&bases>.62&&wrists>.62&&match[1].base.x-match[0].base.x>.48*scale;
  const sign=p=>!p.open&&!p.aim&&(p.point||p.together);
  // Only credit missed poses on a continuing track inside a real two-hand
  // frame. Alternating single hands or two estimates of one hand cannot prime.
  if(distinct&&mode==='find'){
   match.forEach((p,i)=>{
    const h=hands[i];
    if(sign(p))h.signAt=t;
    else if(p.open||p.aim||!h.base||dist(h.base,p.base)>.83*scale)h.signAt=-1e6;
   });
  }
  const pair=distinct&&match.every(p=>p.point);
  const tracked=distinct&&match.some(sign)&&match.every((p,i)=>sign(p)||
    (!p.open&&!p.aim&&t-hands[i].signAt<420&&p.up>.28));
  const straight=two&&!poses.some(p=>p.open||p.aim)&&match.every((p,i)=>p.together||
    (p.up>.42&&(p.point||t-hands[i].signAt<370)))&&wrists<2.95&&bases<2.55&&
    dist(match[0].index,match[1].index)<1.92*scale&&Math.abs(match[0].tip.y-match[1].tip.y)<.96*scale;
  const separation=pair&&gap>1.72&&bases>1.52;
  const separated=tracked&&bases>.91&&gap>1.0&&wrists>.90;
  const closePair=distinct&&straight&&match.every(sign)&&wrists>1.03&&bases>.83&&gap<=1.12;
  if(mode==='find'&&(separated||closePair)){
   if(t-lastAgree>480){armAt=t;preCount=0}
   lastAgree=t;preCount++;
   if(preCount>=2&&t-armAt>=48)dualAt=t;
  }
  const pending=mode==='hold',primed=pending||t-dualAt<3200;
  if(tracked&&mode==='find'){
   expected=mid(match[0].tip,match[1].tip);realScale=scale;
   if(primed&&gap<2.12&&bases<2.92&&match.every(p=>p.up>.38))everInside=t;
  }
  const approached=t-everInside<900;
  const merged=primed&&straight&&gap<(pending?1.48:1.22)&&(distinct||approached||pending);
  let target=merged?mid(match[0].tip,match[1].tip):null;
  let bridge=false,assisted=false;
  // The detector may collapse two touching hands into one. Require a
  // tracked approach or a matching double contour in the expected region.
  if(primed&&!merged&&!separation&&!poses.some(p=>p.open||p.aim||p.turn)&&!distinct&&expected&&
     (!assistedStart||approached)){
   const likely=poses.find(p=>p.together&&
    Math.abs(p.tip.x-expected.x)<Math.max(.12,realScale*1.24)&&
    Math.abs(p.tip.y-expected.y)<Math.max(.16,realScale*1.62));
   const folded=likely?.narrow&&(likely.paired||likely.point);
   const evidence=likely&&((pending&&(likely.narrow||likely.paired))||
    (approached&&likely.up>.50&&(folded||likely.paired||likely.point))||
    (likely.paired&&likely.narrow&&likely.up>.67));
   if(evidence){
    target={x:likely.tip.x,y:likely.tip.y-(likely.paired?.083:.014)*likely.scale};
    bridge=true;
   }else if(locate&&(!poses.length||likely||pending||approached)){
    const shape=locate(expected,realScale,t);
    if(shape&&(shape.score>1.055&&shape.seam>2.7||shape.score>.91&&shape.seam>1.5&&(approached||pending||folded))&&
       (!likely||dist(likely.tip,shape.tip)<realScale*.71)){
     target=shape.tip;bridge=true;assisted=true;
    }
   }
  }
  if(merged&&pending)realScale=mix(realScale,scale,.14);
  if(target&&mode!=='shot'){
   expected=target;
   if(!pending){
    if(activationAt===null||t-lastPrev>460)activationAt=t;
    lastPrev=t;
    // A confirmed pair can disappear behind each other immediately at contact.
    // A lone silhouette still needs a second observation.
    const contact=merged&&distinct&&gap<.87&&t-armAt>=100&&preCount>=3;
    if(contact||t-activationAt>=(merged&&distinct?48:76))begin(activationAt,target);
   }
   if(mode==='hold'){
    lastJoined=t;
    center=mixPoint(center,target,1-Math.exp(-Math.min(155,dt)/(dist(center,target)<.035?92:37)));
   }
  }else if(t-lastPrev>460||separation)activationAt=null;
  const armed=mode==='hold'&&t-startedAt>=READY_MS;
  if(armed){
   const forward=!merged&&(poses.find(p=>p.aim)||poses.find(p=>p.turn));
   const release=forward?'aim':allowPull&&separation?'pull':'';
   if(release){
    if(releaseType!==release||t-lastRelease>330){releaseType=release;releaseAt=t}
    lastRelease=t;
    if(t-releaseAt>=(forward?(forward.aim?56:116):136))fire(t,release,forward?.tip);
   }else if(merged||poses.some(p=>p.open)||t-lastRelease>165){releaseAt=null;releaseType=''}
  }
  hands.forEach((h,i)=>{
   const p=match[i];
   if(p){
    h.base=p.base;h.seen=t;
    if(sign(p)){
     if(h.since===null||t-h.pointAt>350)h.since=t;
     const k=t-h.pointAt>250?1:1-Math.exp(-dt/(15+62*Math.exp(-dist(h.tip,p.tip)*33)));
     h.tip=mixPoint(h.tip,p.tip,k);h.scale=mix(h.scale,p.scale,k);h.pointAt=t;
    }
   }
   h.on=t-h.pointAt<320&&h.since!==null&&t-h.since>=42;
   h.level=mix(h.level,+(h.on||mode==='hold'),1-Math.exp(-dt/(h.on?99:170)));
  });
  const holding=mode==='hold',shot=mode==='shot'?Math.max(0,t-shotAt)/1000:-1;
  const charge=holding?clamp((t-startedAt)/CHARGE_MS):0;
  const focus=holding||shot>=0?center:mid(a.tip,b.tip);
  const close=holding?1:primed&&straight?.25*(1-smooth(.3,1.34,gap)):0;
  return {a,b,focus,shot,charge,armed:holding&&armed,close,holding,primed,bridge,assisted,joined:!!target,
   aligned:straight,both:holding||tracked&&a.on&&b.on,power:shot>=0?power:charge,releaseType,launch,
   remaining:holding?Math.ceil((LOCK_MS-t+lastJoined)/1000):0,
   paused:holding&&t-lastJoined>240,sealScale:shot>=0?shotScale:holding?realScale:0};
 }
 return {reset,step,assist,fire};
}
