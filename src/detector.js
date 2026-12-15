const assets=JSON.parse($('assets').textContent);$('assets').remove();
async function unpack(k,type){
 const data=assets[k];
 const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(data):Uint8Array.from(atob(data),x=>x.charCodeAt(0));
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 const buffer=await new Response(stream).arrayBuffer();
 return type?new Blob([buffer],{type}):new Uint8Array(buffer);
}
let detector,initTask,stream=null,waiting=false,cameraRun=0,trackId=0,videoTime=-1,previousTick=0;
let frameId=null;
async function loadDetector(){
 if(detector)return detector;
 if(initTask)return initTask;
 initTask=(async()=>{
  if(!window.WebAssembly||!window.DecompressionStream||!document.createElement('canvas').getContext('webgl2'))throw Error('compatibility');
  const [js,loader,wasm,model]=await Promise.all([unpack('bundle','text/javascript'),unpack('loader','text/javascript'),unpack('wasm','application/wasm'),unpack('model')]);
  const urls=[js,loader,wasm].map(x=>URL.createObjectURL(x));
  try{
   const {HandLandmarker}=await import(urls[0]);
   detector=await HandLandmarker.createFromOptions({wasmLoaderPath:urls[1],wasmBinaryPath:urls[2]},{
    baseOptions:{modelAssetBuffer:model,delegate:'CPU'},runningMode:'VIDEO',numHands:2,
    minHandDetectionConfidence:.28,minHandPresenceConfidence:.28,minTrackingConfidence:.50
   });
   for(const k of ['bundle','loader','wasm','model'])delete assets[k];
   return detector;
  }finally{urls.forEach(x=>URL.revokeObjectURL(x));}
 })();
 try{return await initTask;}finally{initTask=null;}
}
