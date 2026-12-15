const fs=require('fs'),assert=require('node:assert/strict');
const {dualSeal,tipPose}=new Function(fs.readFileSync('src/fx.js','utf8')+fs.readFileSync('src/seal.js','utf8')+';return {dualSeal,tipPose};')();
const pose=(k,x,up=true)=>({tip:{x:x*k,y:-.16},wrist:{x:(x+.046)*k,y:.13},base:{x:(x+.034)*k,y:.038},index:{x:(x+.016)*k,y:0},up:+up,scale:.155,side:+(k===1),point:true,together:up,narrow:false});
const pair=(x,up=true)=>[pose(-1,x,up),pose(1,x,up)];
const overlap=[{...pose(1,0),point:false,paired:true,narrow:true}];
const front=[{...pose(1,.03),point:false,together:false,aim:true}];
const open=pair(.24).map(p=>({...p,open:true,point:false,together:false}));
for(const period of [33,67,117,178,258]){
 const s=dualSeal();let t=0;
 function run(poses,n=5,pull=false){
  let result;
  for(let i=0;i<n;i++)result=s.step(i%2?poses.slice().reverse():poses,t+=period,null,pull);
  return result;
 }
 for(const one of [[pose(-1,.25)],[pose(1,.24)],overlap,[pose(1,0),pose(1,.007)],open,front]){
  assert(!run(one,35).charge);s.reset();
 }
 assert(!run(pair(.025,false),25).holding);
 assert(run(pair(.33),10).primed);
 assert(!run([pose(1,0)],35).holding);
 assert(!run(pair(.33),10).holding);
 assert(run(pair(.015),23).armed);
 assert(run([],Math.ceil(820/period)+1).shot<0);assert(run([]).armed);assert(!run([],Math.ceil(8100/period)).armed);
 assert(!run(pair(.33),8).armed);assert(run(overlap,22).armed);
 assert(run(pair(.27),7,true).shot>=0);
 assert(run(pair(.27),Math.ceil(4200/Math.min(period,100))+6).shot<0);
 s.reset();run(pair(.35),10);run(pair(.09),5);run(overlap,Math.ceil(1050/period)+1);
 const low=run(overlap,1).charge;assert(run([],2).charge>=low);
 const p=run(overlap,Math.ceil(2350/period));assert(p.charge===1&&p.shot<0);
 assert(run(open,2).shot<0);const fire=run(front,5);assert.equal(fire.releaseType,'aim');assert(fire.shot>=0&&fire.power===1);
 assert(!run(open,Math.ceil(4200/Math.min(period,100))+6).holding);
 // Reproduce alternating misses, imperfect alignment and a transient seal before occlusion.
 s.reset();let q;
 for(let i=0;i<11;i++)q=run(pair(.28).map((p,j)=>i%2===j?{...p,point:false,together:false}:p),1);
 assert(q.primed);assert(!q.holding);
 q=run(pair(.081),Math.ceil(50/period)+1);assert(q.holding);assert(!q.armed);
 q=run([],Math.ceil(310/period));assert(q.armed);assert(q.charge<1);
 q=run([],Math.ceil(2350/period));assert(q.armed);assert.equal(q.charge,1);
 q=run(open,4);assert(q.shot<0);
 q=run(front,4);assert.equal(q.releaseType,'aim');assert(q.shot>=0);
 assert(!s.fire(t));assert(!s.assist(t));
 s.reset();assert(!s.fire(t));assert(s.assist(t));assert(!s.assist(t));
 assert(!s.fire(t+200));assert(s.fire(t+305));assert.equal(run([],2).releaseType,'button');
 s.reset();run(pair(.30),10);run(pair(.06),Math.ceil(60/period)+1);
 q=s.step([],t+=2450);assert(q.armed);assert.equal(q.charge,1);
 q=s.step([],t+=5700);assert(!q.armed);assert(!q.holding&&q.shot<0);
 s.reset();for(let i=0;i<60;i++){q=run([pose(i%2?1:-1,.23)],1);assert(!q.primed)}
 assert(!run(overlap,8).holding);
 s.reset();run(pair(.28),10);assert(!run(open,3).holding);
 assert(!run([pose(1,0)],10).holding);
 console.log('PASS '+period+'ms single, duplicate, palm, horizontal, hold, pause, aim, optional pull, reset, alternating & missed frames, close, 2.45s loss, assist, timeout')
}
// A complete seal visible for just one sample between two-hand and blank frames.
{
 const s=dualSeal();
 for(let i=0;i<8;i++)s.step(pair(.3),i*50);
 assert(s.step(pair(.042),400).holding);
 assert(s.step([],750).armed);
 assert.equal(s.step([],2750).charge,1);
 const oblique=[{...front[0],aim:false,turn:true}];
 assert(s.step(oblique,3050).shot<0);
 assert(s.step([],3110).shot<0);
 assert.equal(s.step(oblique,3180).releaseType,'aim');
 assert(s.step([],3250).shot>=0);
 console.log('PASS contact on one frame, blank camera, intermittent oblique aim');
}
// Synthetic 2-D landmark sets with z missing: oblique, upright and a fist.
{
 const fingers=[[0,1],[-.18,.55],[-.32,.22],[-.42,-.32],[-.48,-.74],[-.45,0],[-.80,-.09],[-1.06,-.14],[-1.32,-.2],
 [0,0],[.02,-.26],[-.1,-.11],[.01,.15],[.23,.04],[.21,-.2],[.1,-.08],[.19,.18],[.45,.10],[.48,-.06],[.39,.02],[.4,.21]];
 const turn=coords=>tipPose(coords.map(([x,y])=>({x:.5-.15*x,y:.5+.15*y})),null,720,720,720,720);
 const upright=fingers.slice(),fist=fingers.slice();
 upright.splice(6,3,[-.45,-.43],[-.45,-.72],[-.45,-1.05]);
 fist.splice(6,3,[-.41,-.23],[-.38,-.13],[-.41,.15]);
 assert(turn(fingers).turn);assert(turn(upright).point);assert(!turn(upright).turn);assert(!turn(fist).turn);
 console.log('PASS oblique with no depth, upright, thumb-up fist');
}
{
 const {projection,FLIGHT,SHOT_END}=new Function(fs.readFileSync('src/fx.js','utf8')+';return {projection,FLIGHT,SHOT_END}')();
 for(const aspect of [339/734,.75,1,16/9,2.16])for(const power of [.14,.48,1])for(const scale of [.47,.89,1.1]){
  let prev=0;
  for(let j=0;j<=90;j++){
   const {center,radius}=projection(j*FLIGHT/90,power,{x:.2,y:-.18},{x:aspect*.4,y:.24},(.015+.121*power)*scale,aspect,false);
   assert(radius>prev);prev=radius;
   if(j===90){assert(radius>.5*Math.min(1,aspect));assert(Math.abs(center.x)<.000001)}
  }
 }
 const s=dualSeal();
 s.assist(0);s.fire(460);
 const frames=[];for(let i=0;i<48;i++)frames.push(s.step([],460+550*i).shot);
 assert(frames.filter(t=>t>=0&&t<FLIGHT).length>=12);
 assert(frames.some(t=>t>=FLIGHT&&t<FLIGHT+.085));
 assert(frames.some(t=>t>=SHOT_END-.18));
 assert(frames.at(-1)<0);
 console.log("PASS 45 combinations of screen, hand and charge level, increasing projected size, center and lag protection");
}
