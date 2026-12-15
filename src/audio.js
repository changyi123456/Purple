let audioCtx,out,recordBus,silent=false,decoding,wind=[],gust,impact,played=null,boom=null,soundAt=0,visualAt=0;
async function audioReady(){
 try{
  if(!audioCtx){
   audioCtx=new AudioContext({latencyHint:'interactive'});
   out=audioCtx.createGain();out.connect(audioCtx.destination);out.gain.value=silent?0:.81;
   if(audioCtx.createMediaStreamDestination){recordBus=audioCtx.createMediaStreamDestination();out.connect(recordBus)}
  }
  if(audioCtx.state==='suspended')await audioCtx.resume();
  if(!decoding)decoding=Promise.all(['blue','red','gust','impact'].map(k=>audioCtx.decodeAudioData(bytes(assets[k]).buffer))).then(parts=>{
   impact=parts.pop();gust=parts.pop();
   wind=parts.map(buffer=>{
    const source=audioCtx.createBufferSource(),gain=audioCtx.createGain(),pan=audioCtx.createStereoPanner();
    source.buffer=buffer;source.loop=true;gain.gain.value=0;
    source.connect(pan).connect(gain).connect(out);source.start();return {source,gain,pan};
   });
  });
  await decoding;
 }catch(e){notify('音效無法啟動，可以先看畫面。')}
}
function hush(){
 if(!audioCtx)return;
 for(const src of [played,boom]){if(src)try{src.stop()}catch{}}
 for(const layer of wind)layer.gain.gain.setTargetAtTime(0,audioCtx.currentTime,.12);
 played=boom=null;
}
function transient(buffer,power){
 const source=audioCtx.createBufferSource(),gain=audioCtx.createGain();
 source.buffer=buffer;gain.gain.value=(.68+.32*power)*($('calm').checked?.61:1);
 source.connect(gain);gain.connect(out);source.start();
 return source;
}
function air(state){
 if(!wind.length)return;
 const t=audioCtx.currentTime;
 for(const [i,hand] of [state.a,state.b].entries()){
  const {source,gain,pan}=wind[i],k=state.charge;
  const level=(.038+hand.level*(.46+.22*k))*(state.shot<0?1:1-smooth(0,.62,state.shot));
  const x=clamp(hand.tip.x*1.28+(i?.15:-.15),-.79,.79);
  pan.pan.setTargetAtTime(x,t,.13);
  gain.gain.setTargetAtTime(level,t,.17);
  source.playbackRate.setTargetAtTime(.89+k*.39+state.close*.056,t,.23);
 }
 if(state.shot<0){played=boom=null;return}
 if(!played){
  played=transient(gust,state.power);
 }else if(state.shot<FLIGHT&&t-soundAt>.005){
  const rate=(state.shot-visualAt)/(t-soundAt);
  played.playbackRate.setTargetAtTime(clamp(rate,.48,1.05),t,.07);
 }
 soundAt=t;visualAt=state.shot;
 // The transient is cued by the first visible pressure-wave frame. Slow
 // renderers keep the onset intact rather than skipping the first samples.
 if(state.shot>=FLIGHT&&!boom)boom=transient(impact,state.power);
}
function setMute(){
 silent=!silent;
 if(out)out.gain.setTargetAtTime(silent?0:.81,audioCtx.currentTime,.025);
 button('sound',silent?'off':'on',silent?'開啟音效':'關閉音效');
 $('sound').setAttribute('aria-pressed',String(!silent));
 if(!silent)audioReady();
}
let recorder=null,recorded='',recordStart=0,recordSize=null;
function recordingUI(){
 const on=!!recorder;
 $('record').classList.toggle('on',on);$('record').querySelector('span').textContent=on?'停止錄影':'錄影';
 $('record').setAttribute('aria-pressed',String(on));
}
function stopRecording(){
 if(!recorder)return;
 if(recorder.state!=='inactive')recorder.stop();
}
function toggleRecording(){
 if(recorder){stopRecording();return}
 if(!window.MediaRecorder||!canvas.captureStream){notify('此瀏覽器無法錄影，仍可即時出招。');return}
 const chunks=[];let videoTrack;
 try{
  const capture=canvas.captureStream(30);videoTrack=capture.getVideoTracks()[0];
  if(recordBus)for(const track of recordBus.stream.getAudioTracks())capture.addTrack(track);
  const mimeType=['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(s=>MediaRecorder.isTypeSupported(s));
  const rec=new MediaRecorder(capture,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:6500000});
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  rec.onerror=()=>notify('錄影中斷，請重新試一次。');
  rec.onstop=()=>{
   videoTrack.stop();recorder=null;recordSize=null;recordingUI();fit();
   if(!chunks.length){notify('沒有錄到畫面，請再試一次。');return}
   if(recorded)URL.revokeObjectURL(recorded);
   const type=rec.mimeType||chunks[0].type;
   recorded=URL.createObjectURL(new Blob(chunks,{type}));
   $('save').href=recorded;$('save').download='Purple-'+Date.now()+(type.includes('mp4')?'.mp4':'.webm');
   $('save').hidden=false;notify('錄影已完成，按「儲存錄影」下載到本機。');
  };
  recordSize=[canvas.width,canvas.height];rec.start(500);recorder=rec;recordStart=performance.now();recordingUI();
  notify('開始錄影，最長 30 秒。'+(silent||!recordBus?'這次不含聲音。':'僅含特效音。'));
 }catch(e){videoTrack?.stop();recorder=null;recordSize=null;recordingUI();notify('這個瀏覽器的錄影格式不支援。')}
}
