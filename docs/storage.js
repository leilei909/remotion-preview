import {entries,canvas,sourceTime,timing,dims} from './engine.js';
const connection=new Promise((resolve,reject)=>{
 const req=indexedDB.open('motion-room',1);
 req.onupgradeneeded=()=>{req.result.createObjectStore('configs');req.result.createObjectStore('media')};
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
});
function request(r){
 return new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})
}
export async function list(){
 const db=await connection;
 return request(db.transaction('configs').objectStore('configs').getAll())
}
export async function loadFiles(id){
 const db=await connection;
 return await request(db.transaction('media').objectStore('media').get(id))||{};
}
export async function save(id,config,files){
 const db=await connection,tx=db.transaction(['configs','media'],'readwrite');
 for(const [key,v] of [['configs',config],['media',files]]){
  if(v===undefined)continue;
  const store=tx.objectStore(key);
  if(v===null)store.delete(id);else store.put(v,id)
 }
 return new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error)})
}
export function snapshot(canvas){return new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('生成封面失败')),'image/jpeg',.87))}
function little(n,k){const a=new Uint8Array(k);for(let i=0;i<k;i++)a[i]=n>>>(8*i)&255;return a}
const word=x=>little(x,2),long=x=>little(x,4),encode=s=>new TextEncoder().encode(s);
const table=Uint32Array.from({length:256},(_,n)=>{for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
// STORE ZIP uses UTF-8 names, no external compression service.
async function archive(files){
 const bytes=[],central=[];let offset=0;
 for(const [path,blob] of entries(files)){
  const name=encode(path),n=blob.size;
  if(offset+n>4000000000)throw Error('作品包超过 4 GB，请先缩小素材');
  let crc=-1;
  for(let i=0;i<n;i+=1048576){
   const page=new Uint8Array(await blob.slice(i,i+1048576).arrayBuffer());
   for(const b of page)crc=(crc>>>8)^table[(crc^b)&255];
  }
  const header=[word(20),word(2048),word(0),word(0),word(0x5c21),long(~crc),long(n),long(n),word(name.length),word(0)];
  bytes.push(long(0x04034b50),...header,name,blob);
  central.push(long(0x02014b50),word(20),...header,word(0),word(0),word(0),long(0),long(offset),name);
  offset+=30+name.length+n;
 }
 const index=new Blob(central),count=Object.keys(files).length;
 return new Blob([...bytes,index,long(0x06054b50),word(0),word(0),word(count),word(count),long(index.size),long(offset),word(0)],{type:'application/zip'})
}
async function fetchBlob(src){const r=await fetch(src);if(!r.ok)throw Error('读取素材失败');return r.blob()}
export async function pack(w,p,rt,files){
 const id=w.id,base=id+'/',data={},spec=JSON.parse(JSON.stringify(w));
 for(const k of ['root','local','settings','parent','poster','thumb','preview','atlas','original'])delete spec[k];
 spec.params=p;spec.cover='cover.jpg';
 const {duration}=timing(w,p,rt.mod);
 spec.displayDuration=duration;
 const cap=canvas(w,800),t=duration*.62;
 await rt.seek(t,p);rt.draw(cap.getContext('2d'),t,p);data[base+spec.cover]=await snapshot(cap);
 for(const [key,slot] of entries(spec.assets)){
   if(!rt.sources[key])continue;
   const f=files[key],file=f||await fetchBlob(rt.sources[key]);
   const ext=(f?.name||slot.src||'').split('.').pop().replace(/[^a-z0-9]/gi,'').slice(0,8)||'bin';
   slot.src='media/'+key+'.'+ext;slot.format=rt.m[key] instanceof HTMLVideoElement?'video':slot.kind==='visual'?'image':slot.kind;
   data[base+slot.src]=file;
 }
 if(!w.module){spec.module='effect.js';data[base+spec.module]=await fetchBlob('./composite.js')}
 for(const path of [w.module,...w.files||[]].filter(Boolean))data[base+path]=await fetchBlob(w.root+path);
 data[base+'config.json']=new Blob([JSON.stringify(spec,null,2)]);
 return archive(data)
}
let lib;
export async function encodable(w){
 if(!window.VideoEncoder||!window.AudioEncoder)return false;
 try{
  const [width,height]=dims(w);
  lib=await import('./vendor/mediabunny.min.mjs');
  return await lib.canEncodeVideo('avc',{width,height,bitrate:12000000})&&await lib.canEncodeAudio('aac',{numberOfChannels:2,sampleRate:48000,bitrate:256000});
 }catch{return false}
}
export async function render(w,p,rt,progress){
 const {Output,Mp4OutputFormat,BufferTarget,CanvasSource,AudioBufferSource}=lib;
 const c=canvas(w),ctx=c.getContext('2d'),{duration,total}=timing(w,p,rt.mod);
 if(duration>180)throw Error('本机导出限制为 180 秒，请先裁剪');
 const output=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target:new BufferTarget()});
 const video=new CanvasSource(c,{codec:'avc',bitrate:14000000,keyFrameInterval:1});
 output.addVideoTrack(video,{frameRate:w.fps});
 const audioKeys=entries(rt.m).filter(([k,m])=>m instanceof HTMLMediaElement&&k!=='base'&&(m instanceof HTMLAudioElement||!rt.m.audio));
 let audio,buffer,tracks=0;
 if(audioKeys.length){
  const mix=new OfflineAudioContext(2,Math.round(48000*total/w.fps),48000);
  for(const [k,el] of audioKeys){
   const src=mix.createBufferSource();
   try{src.buffer=await mix.decodeAudioData(await (await fetchBlob(rt.sources[k])).arrayBuffer())}
   catch{if(el instanceof HTMLVideoElement)continue;throw Error('当前音频格式不支持导出')}
   tracks++;const gain=mix.createGain();gain.gain.value=(p.volume??1)/Math.sqrt(audioKeys.length);
   src.playbackRate.value=w.type==='clip'&&k==='clip'?p.speed:1;
   src.connect(gain).connect(mix.destination);src.start(0,sourceTime(w,k,p,0));
  }
  if(tracks){buffer=await mix.startRendering();audio=new AudioBufferSource({codec:'aac',bitrate:256000});output.addAudioTrack(audio)}
 }
 await output.start();
 try{
  if(audio)await audio.add(buffer);
  for(let i=0;i<total;i++){
    await rt.seek(i/w.fps,p);rt.draw(ctx,i/w.fps,p);
    await video.add(i/w.fps,1/w.fps);progress(Math.round(100*(i+1)/total));
    if(i%5===0)await new Promise(r=>setTimeout(r,1))
  }
  await output.finalize();return new Blob([output.target.buffer],{type:'video/mp4'});
 }catch(e){await output.cancel().catch(()=>{});throw e}
}
