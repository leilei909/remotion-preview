import {runtime,commonConfig,fileType,metadata,sanitize,fields,timing,dims,sourceTime,canvas,image,entries,uid,clamp} from './engine.js';
import {list,loadFiles,save,snapshot,pack,encodable,render} from './storage.js';
import {projector} from './projection.js';
const $=id=>document.getElementById(id),room=$('room'),stage=$('stage'),ctx=stage.getContext('2d'),panel=$('panel'),track=$('track'),intro=$('intro'),editor=$('editor');
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
let w,rt,p,files={},catalog=[],locals=[],index=[],history=[],clock=0,playing=false,rate=1,muted=true,loop=false,frame=-1,at=0,info,busy=false,drag,gl,mode='',timer,hideTimer,notifier,refresh,loadToken=0;
const node=(type,label,cls)=>{const el=document.createElement(type);if(label!==undefined)el.textContent=label;if(cls)el.className=cls;return el};
const button=(str,fn)=>{const b=node('button',str);b.type='button';b.onclick=fn;return b};
const fmt=t=>String(Math.floor(Math.round(t*100)/6000)).padStart(2,'0')+':'+(Math.round(t*100)%6000/100).toFixed(2).padStart(5,'0');
const icon=(id,name,label)=>{const b=$(id);b.querySelector('use').setAttribute('href','#'+name);b.setAttribute('aria-label',label);b.title=label};
function toast(msg){$('alert').textContent=msg;$('alert').hidden=false;clearTimeout(notifier);notifier=setTimeout(()=>$('alert').hidden=true,2500)}
function recalc(){
 info=timing(w,p,rt.mod);
 $('duration').textContent=fmt(info.duration);$('count').textContent=String(info.total).padStart(3,'0');
 $('fps').textContent=w.fps+' FPS';track.setAttribute('aria-valuemax',info.total);
 const a=info.cut;$('segment').hidden=$('zone').hidden=!a;
 if(!a)setLoop(false);
 else{ $('zone').style.left=100*a[0]/info.duration+'%';$('zone').style.width=100*(a[1]-a[0])/info.duration+'%' }
 clock=clamp(clock,0,(info.total-1)/w.fps);
}
function setLoop(value){
 loop=value&&!!info.cut;$('segment').setAttribute('aria-pressed',loop);$('segment').lastChild.textContent=loop?'退出循环':'循环转场';$('zone').classList.toggle('on',loop);
}
function toggleLoop(){
 if(!info.cut)return;stopMotion();setLoop(!loop);if(loop){seek(Math.ceil(info.cut[0]*w.fps)/w.fps);play()}wake();
}
function wake(){
 room.classList.add('show');clearTimeout(hideTimer);
 if(playing&&!drag&&editor.hidden&&!panel.open)hideTimer=setTimeout(()=>{if(playing&&!drag&&editor.hidden&&!panel.open)room.classList.remove('show')},2450);
}
function syncMedia(force=false){
 if(!rt)return;
 const media=entries(rt.m).filter(([,m])=>m instanceof HTMLMediaElement),voices=media.filter(([k,el])=>k!=='base'&&(!rt.m.audio||el instanceof HTMLAudioElement));
 for(const [k,el] of media){
  const target=sourceTime(w,k,p,clock),speed=(w.type==='clip'&&k==='clip'?p.speed:1)*rate;
  el.muted=muted||!voices.some(([key])=>key===k)||p.volume===0;
  el.volume=(p.volume??1)/Math.sqrt(voices.length||1);
  const hold=target>=el.duration;
  if(!playing||hold)el.pause();
  const time=clamp(target,0,Math.max(0,el.duration-.004));
  if((force||Math.abs(el.currentTime-time)>.13)&&Math.abs(el.currentTime-time)>.0008)el.currentTime=time;
  el.playbackRate=clamp(speed,.0625,16);el.preservesPitch=false;
  if(playing&&!hold&&el.paused)el.play().catch(()=>{});
 }
}
function paint(force=false){
 if(!rt)return;
 const f=clamp(Math.floor(clock*w.fps+1e-5),0,info.total-1);
 if(f===frame&&!force)return;
 frame=f;rt.draw(ctx,f/w.fps,p);
 const x=f/Math.max(1,info.total-1);
 $('line').firstElementChild.style.transform='scaleX('+x+')';$('needle').style.left=x*100+'%';
 $('frame').textContent=String(f+1).padStart(3,'0');$('time').textContent=fmt(f/w.fps);track.setAttribute('aria-valuenow',f+1);
}
function tick(now){
 if(!playing)return;
 const dt=Math.min(.2,(now-at)/1000);at=now;clock+=Math.max(0,dt)*rate;
 const start=loop?Math.ceil(info.cut[0]*w.fps)/w.fps:0;
 const end=loop?Math.min(info.duration,Math.max(start+1/w.fps,info.cut[1])):info.duration;
 let reset=false;
 if(clock>=end){clock=start+(clock-end)%Math.max(.001,end-start);reset=true}
 syncMedia(reset);paint();timer=requestAnimationFrame(tick);
}
function play(){
 if(!rt||playing||busy)return;cancelAnimationFrame(glide);
 if(loop&&(clock<info.cut[0]||clock>=info.cut[1]))clock=Math.ceil(info.cut[0]*w.fps)/w.fps;
 playing=true;at=performance.now();syncMedia(true);icon('toggle','pause','暂停');timer=requestAnimationFrame(tick);wake()
}
function pause(silent=false){
 playing=false;cancelAnimationFrame(timer);syncMedia(true);icon('toggle','play','播放');if(!silent)wake()
}
function seek(t){clock=clamp(t,0,(info.total-1)/w.fps);at=performance.now();syncMedia(true);paint(true)}
function step(n){
 stopMotion();pause();setLoop(false);seek((frame+n)/w.fps)
}
function toggle(){stopMotion();playing?pause():play()}
function sound(){muted=!muted;icon('audio',muted?'muted':'loud',muted?'开启声音':'静音');syncMedia(true);wake()}
async function fullscreen(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else pure()}catch{pure()}
}
function pure(){if(!editor.hidden)edit(false);room.classList.toggle('pure');size();if(!room.classList.contains('pure'))wake()}
document.onfullscreenchange=()=>icon('full',document.fullscreenElement?'exit':'expand',document.fullscreenElement?'退出全屏':'全屏');
let glide=0;
function stopMotion(){cancelAnimationFrame(glide);gl?.cancel()}
function grabFrame(){const c=document.createElement("canvas");c.width=stage.width;c.height=stage.height;c.getContext('2d').drawImage(stage,0,0);c.fit=getComputedStyle(stage).objectFit;return c}
function transition(old){
 if(!gl||reduced.matches||!old)return;
 gl.reveal($('picture'),old,stage,()=>{})
}
async function replay(){
 stopMotion();const old=grabFrame();setLoop(false);pause();seek(0);
 if(Object.keys(rt.videos).length)await rt.seek(0,p);
 paint(true);play();transition(old)
}
function goIntro(){
 if(!gl||reduced.matches||w.intro===false){
  play();room.classList.remove('show');return
 }
 intro.hidden=false;room.classList.add('ui-hide');
 gl.intro(intro,rt.m[w.intro?.texture]||stage,()=>{
  intro.hidden=true;room.classList.remove('ui-hide');play();room.classList.remove('show')
 });
 clearTimeout(refresh);refresh=setTimeout(()=>{if(!intro.hidden)play()},1550);
}
intro.onclick=()=>gl?.cancel();
function size(){
 if(!w)return;
 const adaptive=!!rt?.mod?.responsive&&innerWidth/innerHeight<.92&&editor.hidden&&!room.classList.contains('pure');
 room.classList.toggle('adaptive',adaptive);
 let [W,H]=dims(w,Math.min(w.width||1920,innerWidth<650?1080:1920));
 if(adaptive){H=Math.min(2160,Math.round(innerHeight*devicePixelRatio));W=Math.round(H*innerWidth/innerHeight)}
 if(stage.width!==W||stage.height!==H){stage.width=W;stage.height=H}
 room.classList.toggle('contain',w.ratio!=='16:9');paint(true)
}
function mediaChanged(){if(rt&&!playing)paint(true)}
function wire(){
 for(const el of Object.values(rt.videos))el.addEventListener('seeked',mediaChanged);
}
function combine(){index=[...locals,...catalog];$('browse').hidden=index.length<=1;document.querySelector('.info').classList.toggle('withnav',index.length>1)}
async function openWork(item,initial=false,params=null){
 if(!item)return;
 const token=++loadToken;
 const spec=item.local?structuredClone(item):await (await fetch('transitions/'+item.id+'/config.json')).json();
 if(!item.local)spec.root='transitions/'+item.id+'/';
 const nextFiles=spec.local?await loadFiles(spec.id):{};
 const next=await runtime(spec,nextFiles);
 if(token!==loadToken){next.dispose();return}
 stopMotion();const old=rt?grabFrame():null;
 pause(true);rt?.dispose();rt=next;files=nextFiles;w=spec;history=[];
 p=sanitize(w,{...w.params,...w.settings,...params});normalize();
 frame=-1;clock=0;wire();recalc();setLoop(false);
 $('title').textContent=w.title;document.title=w.title+' · 动效放映厅';
 $('method').textContent=w.method||'';$('detail').textContent=w.detail||'';
 $('detail').hidden=!w.detail;
 size();updateStrip(true);editorUI();
 if(initial){try{gl=projector($('notes'))}catch{gl=null}goIntro()}
 else{play();transition(old)}
 if(!initial)window.history.replaceState(null,'','#'+encodeURIComponent(w.id));
}
function nextWork(n){
 openGroup=0;const i=index.findIndex(it=>it.id===w.id);openWork(index[(i+n+index.length)%index.length]).catch(e=>toast(e.message))
}
let stripGen=0,stripTimer;
function updateStrip(initial=false){
 const token=++stripGen;
 clearTimeout(stripTimer);
 stripTimer=setTimeout(async()=>{
  const T=$('strip'),width=T.clientWidth||track.clientWidth||innerWidth*.92,h=T.clientHeight||54;
  const N=clamp(Math.round(width/((h-13)*16/9)),3,55);
  const cw=Math.ceil(width*2/N),ch=Math.round(h*2);
  const off=document.createElement('canvas');off.width=cw*N;off.height=ch;
  const c=off.getContext('2d');c.fillStyle='#101110';c.fillRect(0,0,cw*N,ch);
  const thumb=canvas(w,Math.max(128,cw));
  const tc=thumb.getContext('2d');
  const alt=Object.keys(rt.videos).length?await runtime(w,files):null;
  const engine=alt||rt, atlas=w.atlas&&initial&&!w.local&&!location.hash.includes('?')?await image(w.root+w.atlas.src).catch(()=>null):null;
  const stamp=(i)=>{
   const x=i*cw,A=w.atlas.columns,B=w.atlas.rows,f=Math.floor(i*(info.total-1)/(N-1)),sw=atlas.width/A,sh=atlas.height/B;
   const fit=Math.min((cw-4)/sw,(ch-26)/sh);c.drawImage(atlas,f%A*sw,Math.floor(f/A)*sh,sw,sh,x+(cw-sw*fit)/2,(ch-sh*fit)/2,sw*fit,sh*fit)
  };
  try{
   for(let i=0;i<N;i++){
    if(token!==stripGen)return;
    const t=Math.floor(i*(info.total-1)/(N-1))/w.fps;
    if(atlas)stamp(i);
    else{
     if(alt)await engine.seek(t,p);
     if(token!==stripGen)return;
     engine.draw(tc,t,p);const fit=Math.min((cw-4)/thumb.width,(ch-26)/thumb.height);
     c.drawImage(thumb,i*cw+(cw-thumb.width*fit)/2,(ch-thumb.height*fit)/2,thumb.width*fit,thumb.height*fit);
    }
    if(i%4===3)await new Promise(r=>requestAnimationFrame(r))
   }
   if(token!==stripGen)return;
   c.fillStyle='#aaa9a4';for(let x=3;x<off.width;x+=21)for(let y of [3,ch-9])c.fillRect(x,y,10,6);
   T.width=off.width;T.height=ch;T.getContext('2d').drawImage(off,0,0)
  }finally{alt?.dispose()}
 },initial?0:125)
}
function cursor(x){const r=track.getBoundingClientRect();return clamp((x-r.left)/r.width)}
function scrub(q){seek(Math.round(q*(info.total-1))/w.fps)}
track.onpointerdown=e=>{
 if(!rt||busy)return;
 stopMotion();const q=cursor(e.clientX);drag={q,start:e.clientX,t:performance.now(),speed:0,moved:false,was:playing,loop};pause();track.setPointerCapture(e.pointerId);
};
track.onpointermove=e=>{
 const q=cursor(e.clientX),tip=$('tip');
 tip.hidden=false;tip.textContent='第 '+(Math.round(q*(info.total-1))+1)+' 帧';tip.style.left=clamp(q,.1,.9)*100+'%';
 if(!drag)return;
 if(Math.abs(e.clientX-drag.start)<3&&!drag.moved)return;
 drag.moved=true;setLoop(false);const now=performance.now();
 drag.speed=.4*drag.speed+.6*(q-drag.q)/Math.max(8,now-drag.t);
 drag.q=q;drag.t=now;scrub(q);
};
track.onpointerleave=()=>$('tip').hidden=true;
track.onpointerup=track.onpointercancel=e=>{
 if(!drag)return;const d=drag;drag=null;$('tip').hidden=true;let q=cursor(e.clientX);
 if(!d.moved&&info.cut&&q*info.duration>=info.cut[0]&&q*info.duration<=info.cut[1]){toggleLoop();return}
 setLoop(false);scrub(q);
 if(!d.moved||performance.now()-d.t>94||reduced.matches)return;
 let v=clamp(d.speed,-.0014,.0014),t=performance.now();
 function inertia(now){
  const dt=Math.max(0,now-t);t=now;v*=Math.exp(-dt/92);q=clamp(q+v*dt);
  scrub(q);if(Math.abs(v)>.000035&&q>0&&q<1)glide=requestAnimationFrame(inertia)
 }
 glide=requestAnimationFrame(inertia)
};

function normalize(key){
 if(w.type==='clip'){
  if(key==='to')p.from=Math.max(0,Math.min(p.from,p.to-.04));
  else p.to=Math.min(w.duration,Math.max(p.to,p.from+.04));
 }
 rt.mod?.normalize?.(p,key);
}

function remember(){
 if(!w.local)return;
 w.displayDuration=info.duration;w.settings={...p};const obj=structuredClone(w);
 locals=locals.map(it=>it.id===obj.id?obj:it);combine();
 save(obj.id,obj).catch(()=>toast('保存失败，请检查浏览器储存空间'))
}
function record(){
 history.push({p:{...p},files:{...files},w:structuredClone(w)});
 if(history.length>30)history.shift();$('undo').disabled=false;
}
function change(key){
 normalize(key);recalc();
 if(!playing&&key&&rt.mod?.inspect)clock=clamp(rt.mod.inspect(p,key,clock),0,(info.total-1)/w.fps);
 paint(true);syncMedia(true);updateStrip();
 if(key==='volume'&&muted&&p.volume>0&&playing)sound();
}
let openGroup=0;
async function replace(newFiles,nextP,nextW=w){
 const old=rt,resume=playing,next=await runtime(nextW,newFiles);
 if(old!==rt){next.dispose();return}
 pause();rt=next;w=nextW;files=newFiles;p=nextP;wire();old.dispose();change();editorUI();remember();
 if(resume)play();if(w.local)await save(w.id,w,files);
}
async function restore(){
 if(!history.length)return;
 const state=history.pop();await replace(state.files,state.p,state.w)
}
async function reset(){
 record();const resetFiles=w.local?Object.fromEntries(entries(files).filter(([k])=>!k.startsWith('__'))):{};
 if(w.local)for(let [k,val] of entries(files))if(k.startsWith('__')){if(val)resetFiles[k.slice(2)]=val;else delete resetFiles[k.slice(2)]}
 const orig=w.original?{...w,...w.original}:w;
 await replace(resetFiles,sanitize(orig,orig.params),orig);toast('已恢复默认')
}
function edit(open){
 stopMotion();editor.hidden=!open;document.body.classList.toggle('editing',open);$('tuneButton').setAttribute('aria-expanded',open);
 room.classList.remove('pure');wake();size();updateStrip()
}
function group(label,n){
 const det=node('details');det.open=openGroup===n;det.name='section';det.append(node('summary',label));
 det.ontoggle=()=>{if(det.open){openGroup=n;for(const item of $('fields').children)if(det!==item)item.open=false}};
 $('fields').append(det);return det
}
function fieldRow(det,key,f){
 const row=node('label',undefined,'setting');row.append(node('span',f.label));
 let el=node(f.type==='select'?'select':'input'),out;
 if(f.type==='select')for(const [id,label] of entries(f.options))el.add(new Option(label,id));
 else el.type=f.type==='switch'?'checkbox':f.type;
 el.dataset.param=key;el.setAttribute('aria-label',f.label);
 if(f.type==='range'){Object.assign(el,{min:f.min,max:f.max,step:f.step});out=node('output',String(+p[key].toFixed(3)))}
 if(f.type==='text')el.maxLength=f.limit||100;
 if(f.type==='switch')el.checked=p[key];else el.value=p[key];
 function fill(input){input.style.setProperty('--fill',100*(+input.value-input.min)/Math.max(.00001,input.max-input.min)+'%')}
 if(out)fill(el);
 let active=false;
 el.oninput=()=>{
  if(!active){stopMotion();record();active=true}
  const value=f.type==='switch'?el.checked:f.type==='range'?Number(el.value):el.value;
  p[key]=value;if(out){out.value=String(+value.toFixed(3));fill(el)}change(key);
  for(const item of $('fields').querySelectorAll('input[type=range]')){
    const k=item.dataset.param;
    if(item!==el&&+item.value!==p[k]){item.value=p[k];fill(item);item.nextElementSibling.value=String(+p[k].toFixed(3))}
  }
 };
 el.onchange=el.onblur=()=>{if(active){remember();active=false}};
 row.append(el);if(out)row.append(out);det.append(row)
}
function editorUI(){
 $('undo').disabled=!history.length;$('presets').replaceChildren();$('fields').replaceChildren();
 for(const [name,values] of entries(w.presets)){
  $('presets').append(button(name,()=>{record();p=sanitize(w,{...w.params,...values});change();remember();editorUI()}))
 }
 $('presets').append(button('随机',()=>{
  record();
  if(rt.mod?.randomize)p=rt.mod.randomize(p);
  else for(const [k,f] of entries(fields(w))){
   if(['from','to','volume'].includes(k))continue;
   if(f.type==='range')p[k]=clamp(+(Math.round((f.min+.25*(f.max-f.min)+.5*Math.random()*(f.max-f.min))/f.step)*f.step).toFixed(3),f.min,f.max);
   if(f.type==='select'){const keys=Object.keys(f.options);p[k]=keys[Math.floor(Math.random()*keys.length)]}
  }
  change();remember();editorUI()
 }));
 let gi=0;
 for(const g of w.groups){
  const rows=entries(g.fields);
  for(let start=0;start<rows.length;start+=6){
   const det=group(start?g.title+' · 更多':g.title,gi++);
   for(const [key,f] of rows.slice(start,start+6))fieldRow(det,key,f)
  }
 }
 const det=group('替换素材',gi);
 for(const [key,a] of entries(w.assets)){
  if(a.kind==='text'){if(fields(w)[a.param])fieldRow(det,a.param,fields(w)[a.param]);continue}
  const lbl=node('label',undefined,'file'),file=node('input');file.type='file';file.accept=a.kind==='visual'?'image/*,video/*':a.kind+'/*';file.setAttribute('aria-label','替换'+a.label);
  if(rt.m[key] instanceof HTMLImageElement){const im=node('img');im.src=rt.sources[key];im.alt='';lbl.append(im)}
  lbl.append(node('span',a.label+(files[key]?' · '+files[key].name:'')),node('b','选择文件'),file);
  det.append(lbl);file.onchange=async()=>{
   const f=file.files[0];if(!f)return;
   try{
    const kind=fileType(f);if(!(a.kind===kind||a.kind==='visual'&&['image','video'].includes(kind)))throw Error('请选择对应类型的素材');
    const meta=await metadata(f);if(kind==='video'&&!Number.isFinite(meta.duration))throw Error('无法读取视频时长');record();
    let nextW=structuredClone(w),nextP={...p};
    if(key==='clip'&&w.type==='clip'){
     nextW.original=w.original||{groups:w.groups,duration:w.duration,params:w.params};
     nextW.duration=meta.duration;nextW.params={...w.params,from:0,to:meta.duration};nextW.groups=commonConfig('clip',w.title,meta.duration).groups;
     nextP.from=0;nextP.to=meta.duration;
    }
    const updated={...files,[key]:f};
    if(w.local&&!Object.hasOwn(files,'__'+key))updated['__'+key]=files[key]||null;
    await replace(updated,nextP,nextW);toast('已替换，仅在本机生效')
   }catch(e){toast(e.message)}
  }
 }
 $('privacy').textContent=(w.type==='clip'?'成片内部的元素不能单独调节。':'')+'素材仅在本机处理，分享链接和 JSON 不含文件。';
}
const grip=$('grip');
grip.onpointerdown=e=>{
 const h=editor.clientHeight,y=e.clientY;grip.setPointerCapture(e.pointerId);
 grip.onpointermove=a=>document.body.style.setProperty('--sheet',clamp(h+y-a.clientY,180,innerHeight*.72)+'px');
 grip.onpointerup=a=>{grip.onpointermove=null;if(h+y-a.clientY<185)edit(false)}
};
let returnPlay=false,observer,disposeList=[],selected=[],downloadURL;
function closeList(){observer?.disconnect();disposeList.forEach(fn=>fn());disposeList=[];$('works').replaceChildren()}
function dialog(id,title){
 if(!panel.open){returnPlay=playing;pause(true);panel.showModal()}
 stopMotion();closeList();mode=id;
 panel.className='';$('heading').textContent=title;
 for(const k of ['shortcuts','collection','create','output','confirm'])$(k).hidden=k!==id;
 panel.scrollTop=0;
}
function closePanel(resume=true){
 if(busy)return;panel.close();closeList();mode='';if(resume&&returnPlay)play();wake()
}
panel.oncancel=e=>{e.preventDefault();closePanel()};
$('dismiss').onclick=()=>closePanel();
panel.onclick=e=>{
 if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePanel()}
};
function srcFor(item,path){return (item.root||'transitions/'+item.id+'/')+path}
function cards(){
 closeList();const q=$('find').value.trim().toLowerCase(),filter=$('filter').value;
 const matches=index.filter(it=>it.title.toLowerCase().includes(q)&&(!filter||it.tags.includes(filter)));
 if(!matches.length)$('works').append(node('div','没有匹配的转场','empty'));
 const hooks=new Map();
 observer=new IntersectionObserver(events=>{for(const e of events)hooks.get(e.target)?.(e.isIntersecting)},{root:panel,threshold:.08});
 for(const item of matches){
  const tile=node('div',undefined,'item'),pick=button('',async()=>{
   closePanel(false);
   if(item.id===w?.id)replay();else{openGroup=0;await openWork(item).catch(e=>toast(e.message))}
  });
  pick.className='pick';const thumb=node('img');thumb.alt=item.title;
  const caption=node('div',undefined,'caption');caption.append(node('b',item.title),node('small',(item.displayDuration||item.duration).toFixed(2)+' s'));
  pick.append(thumb,caption,node('small',item.tags.join(' · ')+(item.local?'　仅本机':'')));tile.append(pick);
  if(item.local){const del=button('删除',()=>{
   dialog('confirm','删除本机转场');$('question').textContent='确认删除「'+item.title+'」及其本机素材？';
   $('remove').onclick=async()=>{await save(item.id,null,null);locals=locals.filter(i=>i.id!==item.id);combine();if(item.id===w.id){closePanel(false);edit(false);await openWork(index[0])}else library()}
  });del.className="del";tile.append(del)}
  let vid,url,live=false,rev=0,animator;
  function clear(){
   live=false;rev++;cancelAnimationFrame(animator);
   if(vid){vid.pause?.();vid.remove();vid=null}
   if(url){URL.revokeObjectURL(url);url=null}
  }
  async function moving(){
   if(!live||vid||reduced.matches)return;
   const gen=++rev;
   if(item.preview&&!item.local){
    vid=node('video');vid.playsInline=true;vid.muted=true;vid.loop=true;vid.src=srcFor(item,item.preview);pick.append(vid);vid.play().catch(()=>{});
   }else{
    if(!item.local){const root='transitions/'+item.id+'/';Object.assign(item,await(await fetch(root+'config.json')).json(),{root})}
    const localFiles=item.local?await loadFiles(item.id):{};
    if(!live||gen!==rev)return;
    const runtime0=await runtime(item,localFiles);
    if(!live||gen!==rev){runtime0.dispose();return}
    const a=canvas(item,384),params=sanitize(item,{...item.params,...item.settings});
    vid=a;vid.pause=runtime0.dispose;pick.append(a);let st=performance.now(),last=-1;
    function draw(now){
     if(!live||gen!==rev)return;
     const t=(now-st)/1000%timing(item,params,runtime0.mod).duration;
     if(Math.floor(t*12)!==last){
      last=Math.floor(t*12);for(const [k,v] of entries(runtime0.videos))if(!v.seeking)v.currentTime=Math.min(sourceTime(item,k,params,t),v.duration-.001);
      runtime0.draw(a.getContext('2d'),t,params);
     }
     animator=requestAnimationFrame(draw)
    }
    draw(st)
   }
  }
  hooks.set(tile,visible=>{
    if(!visible){clear();return}
    live=true;
    if(item.poster){url=URL.createObjectURL(item.poster);thumb.src=url}else if(item.cover)thumb.src=srcFor(item,item.cover);
    if(matches.length===1||matchMedia('(hover:none)').matches&&matches.indexOf(item)<2)moving().catch(()=>{})
  });
  pick.onpointerenter=()=>moving().catch(()=>{});pick.onfocus=pick.onpointerenter;
  pick.onpointerleave=()=>{if(matches.length>1&&live){const prior=url;url=null;clear();url=prior;live=true}};
  disposeList.push(clear);$('works').append(tile);observer.observe(tile);
 }
}
function library(){
 dialog('collection','转场总览');panel.className=index.length===1?'solo':'library';
 $('find').value='';$('filter').replaceChildren(new Option('全部分类',''));
 for(const name of new Set(index.flatMap(i=>i.tags)))$('filter').add(new Option(name,name));
 cards();
}
$('find').oninput=cards;$('filter').onchange=cards;
function selection(){
 const type=$('kind').value;
 $('modelRow').hidden=type!=='code';
 $('guide').textContent=type==='ab'?'依次选择 A、B 图片或视频，可再添加音频':type==='clip'?'选择成片，可再添加底图、底片或配音':'复制模板，可用图片、音频等替换原有素材';
 $('chosen').replaceChildren();
 selected.forEach((file,i)=>{
  const row=node('div');row.append(node('span',(i+1)+'　'+file.name),button('移除',()=>{selected.splice(i,1);selection()}));$('chosen').append(row)
 })
}
let choseKind=false;
function addFiles(arr){
 selected.push(...Array.from(arr).filter(fileType));
 if(!choseKind&&selected.length===1&&fileType(selected[0])==='video')$('kind').value='clip';
 if(!$('name').value&&selected.length)$('name').value=selected[0].name.replace(/\.[^.]+$/,'').slice(0,40);
 selection()
}
function addDialog(arr=[]){
 choseKind=false;dialog('create','添加转场');$('create').reset();$('error').textContent='';selected=[];
 $('model').replaceChildren(...catalog.filter(i=>i.type==='code').map(it=>new Option(it.title,it.id)));selection();if(arr.length)addFiles(arr)
}
$('kind').onchange=()=>{choseKind=true;selection()};
$('files').onchange=e=>{addFiles(e.target.files);e.target.value=''};
window.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();if(!panel.open)addDialog();$('drop').classList.add('over')}});
window.addEventListener('drop',e=>{e.preventDefault();$('drop').classList.remove('over');if(!busy){if(mode!=='create')addDialog();addFiles(e.dataTransfer.files)}});
window.addEventListener('dragleave',()=>{$('drop').classList.remove('over')});
$('create').onsubmit=async e=>{
 e.preventDefault();if(busy)return;
 $('error').textContent='';$('createBtn').disabled=true;
 let engine;
 try{
  const title=$('name').value.trim(),type=$('kind').value;
  if(!title)throw Error('请填写名称');
  let cfg;const uploads={};
  const visual=selected.filter(f=>fileType(f)!=='audio'),sounds=selected.filter(f=>fileType(f)==='audio');
  if(type==='code'){
   const root='transitions/'+$('model').value+'/';cfg=await(await fetch(root+'config.json')).json();
   cfg={...cfg,root,id:uid(),title,parent:cfg.id};
   const todo=[...selected];
   for(const [key,a] of entries(cfg.assets)){
    const i=todo.findIndex(f=>fileType(f)===a.kind||a.kind==='visual'&&fileType(f)!=='audio');
    if(i!==-1)uploads[key]=todo.splice(i,1)[0]
   }
   if(todo.length)throw Error('模板中没有足够的对应槽位，请移除多余文件');
  }else{
   if(visual.length>2||sounds.length>1)throw Error('此类型可使用两个画面和一条音频');
   if(type==='ab'){
    if(visual.length!==2)throw Error('请添加两个画面，按 A、B 顺序选择');
    cfg=commonConfig(type,title,2);[uploads.a,uploads.b]=visual;
   }else{
    const v=visual.find(f=>fileType(f)==='video');if(!v)throw Error('请添加 MP4 或 WebM 视频');
    const meta=await metadata(v);
    if(!Number.isFinite(meta.duration))throw Error('无法读出时长，请使用带时长信息的视频');
    cfg=commonConfig(type,title,meta.duration);uploads.clip=v;
    const bg=visual.find(f=>f!==v);if(bg)uploads.base=bg;
    cfg.ratio=meta.width+':'+meta.height;cfg.width=meta.width>meta.height?1920:1080;
   }
   if(sounds.length)uploads.audio=sounds[0];
  }
  cfg.local=true;engine=await runtime(cfg,uploads);
  const img=canvas(cfg,560),params=sanitize(cfg,cfg.params),t=cfg.duration*.59;
  await engine.seek(t,params);engine.draw(img.getContext('2d'),t,params);cfg.poster=await snapshot(img);
  await save(cfg.id,cfg,uploads);locals.unshift(cfg);combine();closePanel(false);openGroup=0;await openWork(cfg);edit(true);
 }catch(e){$('error').textContent=e.message||'素材无法打开，请检查文件格式'}
 finally{engine?.dispose();$('createBtn').disabled=false}
};
async function copy(text){
 try{await navigator.clipboard.writeText(text);toast('已复制');closePanel()}
 catch{const box=$('fallback').querySelector('textarea');box.value=text;$('fallback').showModal();box.select()}
}
function output(){
 dialog('output','导出与分享');$('download').hidden=true;$('progress').textContent='';
 $('linkNote').textContent='分享链接只含参数，替换素材不会上传。'+(w.local?'本机作品须先导出作品包，其他设备才能使用。':'本地地址仅在本机可用。');
 $('share').hidden=false;
 $('export').hidden=true;$('exportNote').hidden=false;$('exportNote').textContent='正在检查本机编码能力…';
 encodable(w).then(ok=>{$('export').hidden=!ok;$('exportNote').hidden=ok;$('exportNote').textContent=ok?'':'此浏览器不支持本地 MP4 编码，可导出作品包。'})
}
function parameterLink(){return location.href.split('#')[0]+'#'+w.id+'?'+encodeURIComponent(JSON.stringify(p))}
$('json').onclick=()=>copy(JSON.stringify({id:w.id,params:p},null,2));
$('share').onclick=()=>copy(parameterLink());
$('done').onclick=()=>$('fallback').close();
async function exportFile(isVideo){
 if(busy)return;busy=true;document.body.classList.add('busy');$('download').hidden=true;
 const progress=$('progress');progress.textContent='正在准备素材…';
 let other;
 try{
  other=await runtime(w,files);
  const b=isVideo?await render(w,p,other,n=>progress.textContent='逐帧渲染　'+n+'%'):await pack(w,p,other,files);
  if(downloadURL)URL.revokeObjectURL(downloadURL);
  const a=$('download');downloadURL=URL.createObjectURL(b);a.href=downloadURL;
  a.download=(isVideo?w.title:w.id)+(isVideo?'.mp4':'.zip');a.textContent='保存 '+a.download;
  a.hidden=false;progress.textContent='已生成 · '+(b.size/1048576).toFixed(2)+' MB';a.click()
 }catch(e){progress.textContent='未能导出：'+e.message}
 finally{other?.dispose();busy=false;document.body.classList.remove('busy')}
}
$('export').onclick=()=>exportFile(true);$('zip').onclick=()=>exportFile(false);
$('again').onclick=replay;$('toggle').onclick=toggle;$('audio').onclick=sound;$('left').onclick=()=>step(-1);$('right').onclick=()=>step(1);
$('segment').onclick=toggleLoop;$('full').onclick=fullscreen;$('library').onclick=library;$('add').onclick=$('more').onclick=()=>addDialog();
$('prevWork').onclick=()=>nextWork(-1);$('nextWork').onclick=()=>nextWork(1);
$('keys').onclick=()=>dialog('shortcuts','快捷键');$('clean').onclick=pure;$('saveButton').onclick=output;
$('tuneButton').onclick=()=>edit(true);$('collapse').onclick=()=>edit(false);$('reset').onclick=reset;$('undo').onclick=restore;
$('screen').onclick=e=>{
 if(room.classList.contains('pure')){pure();return}
 if(!room.classList.contains('show')){wake();return}
 toggle()
};
for(const b of document.querySelectorAll('[data-rate]'))b.onclick=()=>{
 rate=+b.dataset.rate;document.querySelectorAll('[data-rate]').forEach(el=>el.setAttribute('aria-pressed',el===b));syncMedia(true);wake()
};
room.onpointermove=e=>{if(e.pointerType==='mouse'&&intro.hidden)wake()};
room.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))wake()});
window.onkeydown=e=>{
 if(!intro.hidden){e.preventDefault();gl?.cancel();return}
 if(e.key==='Tab'&&!panel.open)wake();
 if(panel.open||$('fallback').open||e.target.matches('input,textarea,select')||!rt)return;
 if(e.metaKey||e.ctrlKey){if(e.key.toLowerCase()==='z'){e.preventDefault();restore()}return}
 const actions={' ':toggle,arrowleft:()=>step(-1),arrowright:()=>step(1),r:replay,m:sound,h:pure,f:fullscreen,l:toggleLoop,'?':$('keys').onclick,escape:()=>{room.classList.remove('pure');edit(false)}};
 const fn=actions[e.key.toLowerCase()];if(fn){e.preventDefault();fn()}
};
window.addEventListener('hashchange',()=>{const [id,s]=location.hash.slice(1).split('?');const item=index.find(i=>i.id===id);if(!item)return toast('此浏览器没有链接对应的作品');let data;try{data=JSON.parse(decodeURIComponent(s))}catch{}openWork(item,false,data).catch(e=>toast(e.message))});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause()});
window.addEventListener('resize',()=>{if(rt){size();updateStrip()}});
new ResizeObserver(()=>{if(rt)updateStrip()}).observe(track);
async function boot(){
 const [id,settings]=location.hash.slice(1).split('?');
 let params;try{params=JSON.parse(decodeURIComponent(settings))}catch{}
 const libraryRequest=fetch('transitions/catalog.json').then(r=>r.json());
 await document.fonts.load('700 32px Screen','转场').catch(()=>{});
 catalog=await libraryRequest;try{locals=await list()}catch{toast('本地储存不可用')}
 combine();
 const item=index.find(it=>it.id===id)||catalog[0]||index[0];
 if(item){await openWork(item,true,item.id===id?params:null);if(id&&item.id!==id)toast('此浏览器没有链接对应的作品')}else addDialog();
}
boot().catch(err=>{toast(err.message);room.classList.add('show')});
