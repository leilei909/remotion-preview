import composite from './composite.js';
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const uid=()=> 'w-'+crypto.randomUUID().slice(0,12);
const range=(label,value,min,max,step=.01)=>({label,value,min,max,step,type:'range'});
const select=(label,value,options)=>({label,value,options,type:'select'});
const color=(label,value)=>({label,value,type:'color'});
const toggle=(label,value)=>({label,value,type:'switch'});
export const entries=o=>Object.entries(o||{});
export const fields=w=>Object.assign({},...w.groups.map(g=>g.fields));
export const defaults=w=>Object.fromEntries(entries(fields(w)).map(([k,v])=>[k,v.value]));
export function sanitize(w,data){
 const p=defaults(w);
 for(const [k,f] of entries(fields(w))){
  const v=data?.[k];if(v==null)continue;
  if(f.type==='range'&&Number.isFinite(+v))p[k]=clamp(+v,f.min,f.max);
  if(f.type==='text')p[k]=Array.from(String(v)).slice(0,f.limit||100).join('');
  if(f.type==='color'&&/^#[a-f0-9]{6}$/i.test(v))p[k]=v;
  if(f.type==='switch'&&typeof v==='boolean')p[k]=v;
  if(f.type==='select'&&Object.hasOwn(f.options,v))p[k]=v;
 }
 return p;
}
export function commonConfig(type,title,d=3.2){
 const w={version:1,id:uid(),title,type,ratio:'16:9',width:1920,duration:d,fps:30,tags:[],assets:{},presets:{},groups:[]};
 const vol=range('音量',1,0,1);
 if(type==='ab'){
  w.method='A/B 转场';w.detail='两张画面按选定方向衔接。';w.tags=['A/B'];
  w.assets={a:{kind:'visual',label:'画面 A'},b:{kind:'visual',label:'画面 B'}};
  w.groups=[{title:'常用',fields:{duration:range('时长 · 秒',d,.3,15,.1),
   direction:select('方向','left',{left:'向左',right:'向右',up:'向上',down:'向下'}),
   intensity:range('强度',.54,0,1),easing:select('缓动','smooth',{smooth:'平滑',linear:'匀速',in:'渐快',out:'渐慢'}),
   volume:vol}},{title:'画面',fields:{zoomA:range('A 缩放',1,1,3),zoomB:range('B 缩放',1,1,3),reverse:toggle('交换画面',false)}}];
  w.presets={'平滑':{},'掠过':{intensity:.92,easing:'out',duration:1.2},'上推':{direction:'up',intensity:.3,duration:2}};
 }else{
  w.method='视频素材';w.detail='只可调节整段画面，成片内部的元素不能单独编辑。';w.tags=['视频素材'];
  w.assets={clip:{kind:'video',label:'视频'},base:{kind:'visual',label:'底层画面'}};
  w.groups=[{title:'常用',fields:{speed:range('速度',1,.1,4,.05),from:range('裁入 · 秒',0,0,Math.max(0,d-.04)),to:range('裁出 · 秒',d,Math.min(.04,d),d),
   zoom:range('缩放',1,.1,4),opacity:range('不透明度',1,0,1),volume:vol}},
   {title:'位置与混合',fields:{x:range('横移 %',0,-100,100,1),y:range('纵移 %',0,-100,100,1),blend:select('混合','source-over',{'source-over':'正常',screen:'滤色',multiply:'正片叠底',overlay:'叠加',lighten:'变亮',difference:'差值'})}},
   {title:'调色',fields:{light:range('亮度',1,0,2),sat:range('饱和度',1,0,2),contrast:range('对比度',1,0,2),tint:color('叠色','#b87f51'),mix:range('叠色比例',0,0,1)}}];
  w.presets={'原色':{},'黑白':{sat:0,contrast:1.13},'叠影':{blend:'screen',opacity:.8}};
 }
 w.assets.audio={kind:'audio',label:'配音 / 音效',audio:true};
 return w;
}
export function fileType(f){
 const kind=f?.type?.split('/')[0];if(['image','video','audio'].includes(kind))return kind;
 const ext=(f?.name||'').toLowerCase().split('.').pop();
 return ['mp4','mov','webm','m4v'].includes(ext)?'video':['jpg','png','webp','jpeg','gif','avif'].includes(ext)?'image':['wav','m4a','mp3','aac','ogg'].includes(ext)?'audio':'';
}
export function image(src){
 const im=new Image();im.src=src;return im.decode().then(()=>im);
}
export function event(el,key,delay=12000){
 return new Promise((res,rej)=>{
  const clear=()=>{clearTimeout(timer);el.removeEventListener(key,ok);el.removeEventListener('error',fail)};
  const ok=()=>{clear();res()},fail=()=>{clear();rej(Error('媒体无法读取，请检查文件格式'))};
  const timer=setTimeout(fail,delay);el.addEventListener(key,ok);el.addEventListener('error',fail);
 });
}
export async function media(src,kind){
 if(kind==='image')return image(src);
 const el=document.createElement(kind);el.muted=true;el.playsInline=true;el.preload='auto';
 const ready=event(el,'loadeddata');el.src=src;await ready;return el;
}
export async function metadata(file){
 const url=URL.createObjectURL(file);
 try{
  const item=await media(url,fileType(file));
  if(item instanceof HTMLVideoElement&&!Number.isFinite(item.duration)){
    const changed=event(item,'durationchange',3000);item.currentTime=1e8;await changed.catch(()=>{});
  }
  return {duration:item.duration,width:item.videoWidth||item.width,height:item.videoHeight||item.height}
 }
 finally{URL.revokeObjectURL(url)}
}
export function sourceTime(w,k,p,t){return w.type==='clip'&&k==='clip'?p.from+t*p.speed:t}
export function timing(w,p,mod){
 let duration=w.type==='clip'?(p.to-p.from)/p.speed:w.type==='ab'?p.duration:w.duration;
 duration=Math.max(1/w.fps,duration);
 const cut=mod?.cut?mod.cut(p):w.type==='ab'?[.15*duration,.85*duration]:w.type==='clip'&&w.cut?[clamp((w.cut[0]-p.from)/p.speed,0,duration),clamp((w.cut[1]-p.from)/p.speed,0,duration)]:w.cut;
 return {duration,cut:cut&&cut[1]>cut[0]?cut:null,total:Math.max(1,Math.ceil(duration*w.fps-1e-6))};
}
export function dims(w,width=w.width||1920){
 const [a,b]=w.ratio.split(':').map(Number);return [Math.round(width/2)*2,Math.round(width*b/a/2)*2]
}
export function canvas(w,width){const a=document.createElement('canvas');[a.width,a.height]=dims(w,width);return a}
export async function runtime(w,files={},root=w.root){
 const urls=[],sources={},m={},videos={};
 const mod=w.module?(await import(/* webpackIgnore: true */ new URL(root+w.module,document.baseURI).href)).default:null;
 const dispose=()=>{for(const el of Object.values(m))if(el.pause){el.pause();el.removeAttribute('src');el.load()}urls.forEach(url=>URL.revokeObjectURL(url))};
 try{
  await Promise.all(entries(w.assets).map(async ([key,a])=>{
   if(a.kind==='text')return;
   const f=files[key];if(!f&&!a.src)return;
   const url=f?URL.createObjectURL(f):root+a.src;
   if(f)urls.push(url);sources[key]=url;
   const kind=f?fileType(f):a.kind==='visual'?a.format||fileType({name:a.src})||'image':a.kind;
   m[key]=await media(url,kind);
   if(kind==='video')videos[key]=m[key];
  }));
  const draw=(mod||composite).prepare(m,w);
  const seek=async(t,p)=>{
   await Promise.all(entries(videos).map(async ([k,el])=>{
    const pos=clamp(sourceTime(w,k,p,t),0,Math.max(0,el.duration-.002));
    if(Math.abs(el.currentTime-pos)<.0002&&!el.seeking)return;
    const done=event(el,'seeked');el.currentTime=pos;await done;
   }));
  };
  return {draw,seek,dispose,mod,m,videos,sources};
 }catch(err){dispose();throw err}
}
