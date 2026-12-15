const {min,max,sqrt}=Math;
const canvas=$('scene'),feed=$('feed'),stage=$('stage');
const paths={
 on:'<path d="M3 9h4l6-5v16l-6-5H3z" fill="currentColor"/><path d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
 off:'<path d="M3 9h4l6-5v16l-6-5H3z" fill="currentColor"/><path d="m17 9 5 6m0-6-5 6"/>',
 help:'<path d="M9.1 9a3 3 0 1 1 4.9 2.2c-1 .85-2 1.3-2 2.8m0 3.1v.2"/><circle cx="12" cy="12" r="10.45"/>',
 expand:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6M3 15v6h6"/>',
 shrink:'<path d="M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3"/>',
 close:'<path d="m5 5 14 14M5 19 19 5"/>',
 camera:'<path d="M2 7h5l2-3h6l2 3h5q1 0 1 2v10q0 2-2 2H3q-2 0-2-2V9q0-2 1-2Z"/><circle cx="12" cy="13.5" r="4.3"/>',
 play:'<path d="M5 3l16 9-16 9z"/>'
};
const icon=name=>'<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>';
function button(id,key,label){const b=$(id);b.innerHTML=icon(key);if(label){b.title=label;b.setAttribute('aria-label',label)}}
for(const [id,k] of Object.entries({sound:'on',guide:'help',expand:'expand',exit:'close',close:'close'}))button(id,k);
for(const [id,k] of [['camera','camera'],['demo','play']])$(id).querySelector('i').innerHTML=icon(k);
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
$('calm').checked=reduced.matches;
let mode='home',selection=2,beginAt=0,quality=1,draw,lastDraw=0,cost=0,noticeId,apart,joined,forward,manual=null,lastData,readingAt=-500,lastMirror=-500,lastSound=0;
const seal=dualSeal(),profile=silhouette();
let cameraView=0,probe=0;
function notify(text){
 clearTimeout(noticeId);$('message').textContent=text;$('message').hidden=!text;
 noticeId=setTimeout(()=>{$('message').hidden=true},text.includes('開始錄影')?1450:3400);
}
function fit(){
 if(recordSize)return;
 const w=stage.clientWidth,h=stage.clientHeight;
 const cap=mode==="live"?(quality<.55?360000:quality<.9?520000:940000):(quality<.55?550000:quality<.9?940000:1620000);
 const ratio=min(2,devicePixelRatio||1,sqrt(cap/max(1,w*h)));
 canvas.width=max(2,Math.round(w*ratio/2)*2);canvas.height=max(2,Math.round(h*ratio/2)*2);
}
function cue(text){
 if($('cue').textContent!==text)$('cue').textContent=text;
}
function setMode(m){
 mode=m;$('progress').classList.remove('full');fit();stage.dataset.mode=m;$('start').hidden=m!=='home';$('controls').hidden=m==='home';
 $('exit').hidden=m==='home';$('actions').hidden=m!=='live';$('guide').hidden=m==='demo'||m==='loading';
 $('record').hidden=!window.MediaRecorder||!canvas.captureStream;
 (m==='live'?$('actions'):stage).append($('save'));$('save').classList.toggle('outside',m!=='live');
 $('progress').hidden=m==='loading';notify('');
}
function resetCast(){
 seal.reset();profile.clear();cameraView=probe=0;lastData=null;manual=null;readingAt=-500;hush();$('hold').classList.remove('pressed','ready');$('hold').disabled=false;$('hold').textContent='一鍵集氣';
}
function home(){
 cameraRun++;resetCast();stopRecording();
 if(stream){for(const tr of stream.getTracks()){tr.onended=null;tr.stop()}stream=null}
 feed.pause();feed.srcObject=null;videoTime=-1;mirror.width=1;
 $('help').close();setMode('home');select(2,false);
}
const tabs=[...document.querySelectorAll('#tabs button')];
function select(i,sound=true){
 selection=i;tabs.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
 if(sound){audioReady();lastSound=performance.now()+3500}
 else lastSound=0;
}
tabs.forEach((b,n)=>b.onclick=()=>select(n));
async function demo(){
 if(mode!=='home')return;
 const ticket=++cameraRun;setMode('loading');cue('準備示範…');lastSound=0;hush();
 await audioReady();if(ticket!==cameraRun)return;
 setMode('demo');beginAt=performance.now();
}
function staged(t,aspect,tab=-1){
 const demo=tab===-1;
 const pair=demo?t>=3.5&&t<7:tab===2;
 const image=pair?joined:demo&&t>=7?forward:apart;
 const v=viewSize(aspect,image.width/image.height,false,pair);
 const side=pair?.009:.238;
 const y=(pair?-.141:-.096)*v.y;
 const focus={x:0,y:-.141*(demo&&t>=7?viewSize(aspect,joined.width/joined.height,false,true).y:v.y)};
 const a={tip:{x:-side*v.x,y},level:demo?smooth(.12,1.48,t):+(tab!==1),scale:.2};
 const b={tip:{x:side*v.x,y},level:demo?smooth(1.25,2.37,t):+(tab!==0),scale:.2};
 const charge=demo?clamp((t-3.5)/(CHARGE_MS/1000)):pair?.82+.065*Math.sin(t*1.4):0;
 const shot=demo&&t>=7?t-7:-1;
 return {a,b,focus,image,pair,launch:shot>=0?{x:.018*v.x,y:.01*v.y}:null,charge,power:charge,holding:pair,close:+pair,shot,time:t,live:false};
}
function takeData(data,mirrored,zoom){
 return data.landmarks.map((lm,i)=>{
  let cat=data.handedness[i]?.[0];
  if(mirrored){
   lm=lm.map(p=>({...p,x:1-p.x}));
   if(cat)cat={...cat,categoryName:cat.categoryName==='Left'?'Right':'Left'};
  }
  if(zoom!==1)lm=lm.map(p=>({...p,x:.5+(p.x-.5)/zoom,y:.5+(p.y-.5)/zoom,z:p.z/zoom}));
  return tipPose(lm,cat,canvas.width,canvas.height,feed.videoWidth,feed.videoHeight);
 });
}
const mirror=document.createElement('canvas'),mirrorG=mirror.getContext('2d');
let stamp=0;
function infer(input,flipped,now,zoom=1){
 stamp=Math.max(stamp+1,Math.round(now));
 return takeData(detector.detectForVideo(input,stamp),flipped,zoom);
}
function detect(now){
 if(!stream||!detector||feed.readyState<2||!feed.videoWidth)return;
 if(now-previousTick<34||feed.currentTime===videoTime)return;
 previousTick=now;videoTime=feed.currentTime;
 function sample(view){
  if(!view)return infer(feed,false,now);
  const flipped=view%2===1,zoom=view>1?1.1:1;
  if(mirror.width!==feed.videoWidth||mirror.height!==feed.videoHeight){mirror.width=feed.videoWidth;mirror.height=feed.videoHeight}
  const sx=flipped?-zoom:zoom;
  mirrorG.setTransform(sx,0,0,zoom,.5*(1-sx)*mirror.width,.5*(1-zoom)*mirror.height);
  mirrorG.drawImage(feed,0,0);
  return infer(mirror,flipped,now,zoom);
 }
 let poses=sample(cameraView);
 // Select a whole set of observations from a single view. Never union hands
 // from different crops. Unproject coordinates before comparing positions.
 const score=ps=>ps.reduce((s,p)=>s+((p.aim||p.turn)&&lastData?.armed?8:p.point||p.together?3:p.open?1.5:1),0);
 if((poses.length<2||score(poses)<6)&&now-lastMirror>125&&!poses.some(p=>lastData?.holding&&(p.aim||p.turn||p.together))){
  lastMirror=now;
  do{probe=(probe+1)%4}while(probe===cameraView);
  const alt=sample(probe);
  if(score(alt)>score(poses)){poses=alt;cameraView=probe}
 }
 lastData=seal.step(poses,now,(target,scale,t)=>profile(feed,canvas.width/canvas.height,target,scale,t),$('pull').checked);
 readingAt=now;
}
function refreshSeal(now){
 lastData=seal.step([],now);readingAt=now;
}
function manualDown(id){
 if(mode!=='live'||manual||$('help').open||lastData?.shot>=0)return;
 const now=performance.now();
 if(lastData?.holding){
  if(seal.fire(now))refreshSeal(now);
  return;
 }
 if(!seal.assist(now))return;
 manual={id,at:now};
 refreshSeal(now);$('hold').classList.add('pressed');
}
function manualUp(id){
 if(!manual||manual.id!==id)return;
 const now=performance.now(),held=now-manual.at;
 manual=null;$('hold').classList.remove('pressed');
 // Quick tap lets the user put their hand back in view. Holding, then
 // releasing the control still works as a fully manual cast.
 if(held>=READY_MS&&seal.fire(now))refreshSeal(now);
}
function cameraState(now){
 if(lastData?.shot>=0||manual)refreshSeal(now);
 else{
  detect(now);
  if(!lastData||now-readingAt>260)lastData=seal.step([],now);
 }
 const p=lastData;
 const {a,b,both,shot,charge,armed,holding,paused,primed,remaining}=p;
 if(manual&&!holding){manual=null;$('hold').classList.remove('pressed')}
 const meter=Math.floor(charge*100)+'%';
 const action=$('hold');
 const label=shot>=0?'發射中':manual?'放開發射':armed?'發射':holding?'集氣中':'一鍵集氣';
 if(action.textContent!==label)action.textContent=label;
 action.classList.toggle('ready',armed&&!manual);
 action.disabled=shot>=0;
 let hint;
 if(shot>=0)hint=shot<FLIGHT?'茈　發射':shot<FLIGHT+1.46?'茈　爆發':'雙手分開，準備下一次結印';
 else if(manual)hint=armed?'集氣 '+meter+'　放開發射':'茈　開始集氣';
 else if(armed&&paused&&remaining<=3)hint='剩 '+Math.max(1,remaining)+' 秒　向前指或點「發射」';
 else if(armed)hint=(charge===1?'已集滿':'可發射 '+meter)+'　拇指朝上，食指向前';
 else if(holding)hint='結印成功　自動集氣 '+meter;
 else if(primed)hint='蒼、赫就緒　雙掌合十，食指朝上';
 else if(both)hint='雙手稍微分開，讓手腕入鏡';
 else hint=a.on?'蒼　伸出右手食指':b.on?'赫　伸出左手食指':'雙手分開，各伸一根食指';
 cue(hint);
 $('progress').firstElementChild.style.transform='scaleX('+(shot>=0?0:charge)+')';
 $('progress').classList.toggle('full',charge>=1&&shot<0);
 return {...p,time:now*.001,live:true,image:feed};
}
function loop(now){
 requestAnimationFrame(loop);
 if(!draw||document.hidden||$('help').open)return;
 if(now-lastDraw<(mode==='home'?($('calm').checked?90:31):13))return;
 const delay=now-lastDraw;const before=performance.now();lastDraw=now;
 const aspect=canvas.width/canvas.height;
 let p;
 if(mode==='live'){
  try{p=cameraState(now)}catch(e){console.error(e);home();notify('追蹤中斷，請重新開啟鏡頭。');return}
 }else if(mode==='demo'){
  const previous=now-delay-beginAt-7000;
  if(previous+delay>0)beginAt+=skipDelay(Math.max(0,previous),Math.min(delay,previous+delay));
  const t=(now-beginAt)/1000;
  if(t>=7+SHOT_END){home();return}
  p=staged(t,aspect);
  cue(t<1.25?'蒼　伸出左手食指':t<2.55?'赫　伸出右手食指':t<3.5?'將雙手往中央合攏':t<5.76?'合掌結印　集氣 '+Math.floor(p.charge*100)+'%':t<7?'蓄力完成　單手往鏡頭一指':t<7+FLIGHT?'茈　發射':'虛式「茈」　爆發');
  $('progress').firstElementChild.style.transform='scaleX('+t/(7+SHOT_END)+')';
 }else p=staged(now*.001,aspect,selection);
 if(mode==='live'||mode==='demo'||now<lastSound)air(p);
 else if(lastSound){hush();lastSound=0}
 if(recorder){
  const left=30-Math.floor((now-recordStart)/1000);
  if(left<=0)stopRecording();else $('record').querySelector('span').textContent='停止 '+left+'s';
 }
 draw({...p,quality,calm:$('calm').checked});
 cost=.90*cost+.10*Math.max(performance.now()-before,Math.min(134,delay)*($("calm").checked?.21:.66));
 if(cost>34&&quality>.5&&!recordSize){quality=quality>.8?.72:.44;cost=0;fit()}
}
async function camera(){
 if(mode!=='home')return;
 if(!navigator.mediaDevices?.getUserMedia){notify('請用新版 Chrome 或 Edge 開啟鏡頭，或先觀看示範。');return}
 hush();lastSound=0;const ticket=++cameraRun;setMode('loading');cue('載入本機手勢模型…');
 try{
  await Promise.all([audioReady(),loadDetector()]);
  if(ticket!==cameraRun)return;
  cue('請允許鏡頭權限');
  const capture=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}},audio:false});
  if(ticket!==cameraRun||document.hidden){capture.getTracks().forEach(t=>t.stop());if(ticket===cameraRun)home();return}
  stream=capture;feed.srcObject=capture;stream.getVideoTracks()[0].onended=()=>{home();notify('鏡頭已中斷。')};
  await feed.play();if(ticket!==cameraRun)return;
  setMode('live');seal.reset();cue('先分開雙手，各伸一根食指');
 }catch(e){
  if(ticket!==cameraRun)return;
  home();notify(!detector?'無法載入模型，請開啟瀏覽器硬體加速。':e.name==='NotAllowedError'?'未取得鏡頭權限，仍可觀看示範。':'鏡頭未能啟動，請檢查裝置或先觀看示範。');
 }
}
$('camera').onclick=camera;$('demo').onclick=demo;$('sound').onclick=setMute;$('exit').onclick=home;
$('guide').onclick=()=>{if(mode==='live'){stopRecording();resetCast()}else {hush();lastSound=0}$('help').showModal()};
$('close').onclick=$('okay').onclick=()=>$('help').close();
$('license').onclick=async()=>{
 const u=URL.createObjectURL(await unpack('license','text/plain')),link=document.createElement('a');
 link.href=u;link.download='Purple-credits.txt';link.click();setTimeout(()=>URL.revokeObjectURL(u),45000);
};
$('record').onclick=toggleRecording;
$('hold').onpointerdown=e=>{
 if(e.button!==0)return;
 e.preventDefault();$('hold').setPointerCapture(e.pointerId);manualDown(e.pointerId);
};
$('hold').onpointerup=e=>manualUp(e.pointerId);
$('hold').onpointercancel=e=>{if(manual?.id===e.pointerId)resetCast()};
$('hold').onclick=e=>{
 if(e.detail===0&&!manual){manualDown('click');manualUp('click')}
};
$('hold').oncontextmenu=e=>e.preventDefault();
document.addEventListener('click',e=>{if(e.detail&&!$('help').open&&e.target.closest('button'))document.activeElement?.blur()});
document.addEventListener('keydown',e=>{
 if($('help').open)return;
 if(e.code==='Escape'&&mode!=='home'){home();return}
 if(e.code==='Space'&&mode==='live'&&!e.target.closest('input,button:not(#hold):not(#camera),a')){
  e.preventDefault();if(!e.repeat)manualDown('key');
 }
});
document.addEventListener('keyup',e=>{if(e.code==='Space')manualUp('key')});
document.addEventListener('visibilitychange',()=>{if(document.hidden)home()});
window.addEventListener('pagehide',home);
window.addEventListener('blur',()=>{if(manual)resetCast()});
$('expand').onclick=async()=>{
 try{
  if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();
 }catch{notify('這個瀏覽器無法切換全螢幕，可以將手機橫放。')}
};
document.addEventListener('fullscreenchange',()=>button('expand',document.fullscreenElement?'shrink':'expand',document.fullscreenElement?'退出全螢幕':'全螢幕'));
async function imageAsset(s){const img=new Image();img.src='data:image/png;base64,'+s;await img.decode();return img}
async function boot(){
 fit();new ResizeObserver(fit).observe(stage);setMode('home');select(2,false);
 [apart,joined,forward]=await Promise.all([imageAsset(assets.apart),imageAsset(assets.joined),imageAsset(assets.aim)]);
 $('two').src=apart.src;$('one').src=joined.src;$('aim').src=forward.src;
 draw=createScene(canvas,bytes(assets.curl));delete assets.curl;
 requestAnimationFrame(loop);
}
boot().catch(e=>{console.error(e);notify('無法顯示特效，請用支援 WebGL 2 的瀏覽器開啟。')});
