// Shared time-based renderer. Seed values come from Remotion random('n'+i+'-'+j).
import seeds from './seeds.js';
const clamp=n=>Math.max(0,Math.min(1,n)),ease=n=>1-(1-clamp(n))**3;
function randomize(p){
 const r=(a,b)=>+(a+Math.random()*(b-a)).toFixed(2);
 return {...p,count:Math.round(r(45,148)),size:r(.7,1.62),speed:r(.53,1.37),spread:r(.78,1.71),
 spin:r(.4,2),flip:r(.2,2),blur:r(.12,1.8),zoom:Math.round(r(130,650)),direction:['left','right','up','down'][Math.floor(Math.random()*4)],
 ink:['#6e211b','#292421','#184733'][Math.floor(Math.random()*3)],appear:r(.25,1.44),paperMix:r(.05,.42),paper:'#edddbf'};
}
function bitmap(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 draw(c.getContext('2d'),c.width,c.height);return c;
}
// Pre-rasterize the moving shadows and blur levels once, not 95 times per frame.
function prepare(images){
 const {hero,note,bg}=images;
 const portrait=bitmap(1920,1400,c=>{
   c.filter='saturate(.68) contrast(1.04)';c.shadowBlur=24;c.shadowColor='#21110688';c.shadowOffsetX=18;c.shadowOffsetY=17;
   const w=1280*hero.width/hero.height;c.drawImage(hero,(1920-w)/2,60,w,1280);
 });
 const texture=bitmap(1920,1080,c=>{
   const s=Math.max(1920/bg.width,1080/bg.height);c.drawImage(bg,(1920-bg.width*s)/2,(1080-bg.height*s)/2,bg.width*s,bg.height*s);
 });
 const ratio=Math.min(1.6,Math.max(.2,note.height/note.width));
 const sprites=new Map();
 function bill(b,light=1){
   const blur=Math.round(b*2)/2, key=blur+':'+light;
   if(!sprites.has(key)){
     if(sprites.size>60)sprites.clear();
     sprites.set(key,bitmap(480,Math.ceil(400*ratio)+80,c=>{
       c.filter='brightness('+light+') blur('+blur+'px)';c.shadowBlur=15;c.shadowOffsetY=10;c.shadowColor='#180e084a';
       c.drawImage(note,40,40,400,400*ratio);
     }));
   }
   return sprites.get(key);
 }
 function layer(c,x,y,w,deg,blur,light=1,turn=0,tilt=0){
   const img=bill(blur,light),a=turn*Math.PI/180,b=tilt*Math.PI/180;
   c.save();c.translate(x,y);c.rotate(deg*Math.PI/180);
   c.transform(Math.cos(b),Math.sin(a)*Math.sin(b),0,Math.cos(a),0,0);
   const s=w/400;c.drawImage(img,-s*img.width/2,-s*img.height/2,s*img.width,s*img.height);c.restore();
 }
 const shade=bitmap(1920,1080,(c,w,h)=>{
   c.save();c.scale(1,h/w);
   const a=c.createRadialGradient(w/2,w/2,0,w/2,w/2,w/Math.SQRT2);
   for(const [at,col] of [[0,'#12080200'],[.47,'#12080200'],[.83,'#12080238'],[1,'#0802006a']])a.addColorStop(at,col);
   c.fillStyle=a;c.fillRect(0,0,w,w);c.restore();
   const g=c.createLinearGradient(0,h*.79,0,h);g.addColorStop(0,'#08060400');g.addColorStop(1,'#08060480');c.fillStyle=g;c.fillRect(0,0,w,h);
 });
 const titleCache=new Map();
 function title(p){
   const key=p.word+p.ink;
   if(!titleCache.has(key)){
    if(titleCache.size>3)titleCache.clear();
    const n=Array.from(p.word).length;
    titleCache.set(key,bitmap(760*Math.max(n,1),820,(c,w,h)=>{
      c.font='900 650px "Songti SC",Screen,STSong,serif';c.textAlign='center';c.textBaseline='alphabetic';
      const m=c.measureText(p.word),y=(h+m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2;
      c.shadowColor='#180e0a55';c.shadowBlur=10;c.shadowOffsetY=5;
      for(const [dx,col] of [[-3,'#e5353190'],[3,'#008eb695'],[0,p.ink]]){c.fillStyle=col;c.fillText(p.word,w/2+dx,y);c.shadowColor='transparent'}
    }));
   }
   return titleCache.get(key);
 }
 return function draw(c,t,p) {
  const tall=c.canvas.height>c.canvas.width;
  const W=tall?1080:1920,scale=c.canvas.width/W,H=tall?c.canvas.height/scale:1080;
  const tx=tall?145+p.textX*.41:p.textX,ty=tall?H*.23+p.textY-487:p.textY;
  c.save();c.setTransform(scale,0,0,scale,0,0);c.save();
  c.translate(W/2,H/2);c.scale(1+.009*t,1+.009*t);c.translate(-W/2,-H/2);
  c.fillStyle='#f8f6f0';c.fillRect(0,0,W,H);c.drawImage(texture,(W-H*16/9)/2,0,H*16/9,H);
  if(p.paperMix){c.globalAlpha=p.paperMix;c.fillStyle=p.paper;c.fillRect(0,0,W,H);c.globalAlpha=1}
  for(let i=0;i<p.count;i++){
   const [a,b,d,e,f,g,k]=seeds[i],age=t*p.speed+.62-a*1.36;
   if(age<0)continue;
   let x=2030-(930+1780*b)*(1-Math.exp(-.97*age))+90*Math.sin(3*age+i)*p.spread;
   let y=480+((d-.5)*760+age*(e*610-510))*p.spread+age*age*245;
   if(p.direction==='right')x=1920-x;
   if(p.direction==='up'||p.direction==='down'){
     const h=x*1080/1920;x=960+((d-.5)*1930+age*(e-.5)*510)*p.spread;y=p.direction==='up'?h:1080-h;
   }
   const w=(88+f*191)*p.size;
   if(tall){x*=W/1920;y=y*H/1080-90}
   if(x < -w || x > W+w || y < -w || y > H+w)continue;
   c.globalAlpha=1-.61*ease((t-p.appear)/.42)*clamp(1-Math.hypot(x-tx,(y-ty)*.42)/570);
   layer(c,x,y,w,i*59+age*(g-.5)*245*p.spin,(w>236?3:.8)*p.blur,Math.round((.68+.35*k)*10)/10,age*223*p.flip+i*23,24);
  }
  c.globalAlpha=1;
  const u=clamp((t-p.appear+.025)/.235),s=ease(u)+.09*Math.sin(u*Math.PI);
  if(u&&p.word){
    const a=title(p),letters=Array.from(p.word).length;
    const fit=letters<2?10:Math.max(240,Math.min(W-tx,tx)*1.86)/(letters*370);
    const v=(.72+s*.28)*Math.min(fit,p.font/650*(tall?Math.min(1.25,H/1750):1));
    c.save();c.translate(tx,ty+(1-s)*.26*p.font);c.scale(.565*v,1.047*v);
    c.globalAlpha=ease(u*1.6);if(u<1)c.filter='blur('+((1-u)**3*13*scale)+'px)';
    c.drawImage(a,-a.width/2,-a.height/2);c.restore();
  }
  const height=((tall?Math.min(H*.625,1510):980)+p.zoom*(1-ease(t/2.65)))*p.person;
  const px=(tall?W*.59+p.x-1050:p.x)-74*(1-ease(t/2))-height*.033;
  if(height)c.drawImage(portrait,px-.75*height,H-1080+p.y-height*1340/1280,height*1.5,height*1400/1280);
  if(p.count)for(let i=0;i<2;i++)layer(c,i?W+70-t*p.speed*51:65*t*p.speed-95,i?120:H-140,550*p.size,23+i*110+t*8*p.spin,4*p.blur);
  c.restore();
  if(p.vignette){c.globalAlpha=Math.min(1,p.vignette);c.drawImage(shade,0,0,W,H);
    if(p.vignette>1){c.globalAlpha=p.vignette-1;c.drawImage(shade,0,0,W,H)}c.globalAlpha=1}
  if(p.wipe!=='off'&&t>=p.start){
    const q=clamp((t-p.start)/p.length)-1,vertical=p.wipe==='up'||p.wipe==='down';
    const sign=p.wipe==='left'||p.wipe==='up'?1:-1;
    const width=Math.max(3760,(H+340)/ratio);
    layer(c,W/2+(vertical?95:-(width+W)*.61*sign)*q,H/2+(vertical?-(width*ratio+H)*.84*sign:95)*q,width,-5+q*9,2.5,.81);
  }
  c.restore();
 };
}
export default {randomize,prepare,responsive:true,
 inspect(p,key,t){
    if(['word','font','textX','textY','ink','appear'].includes(key)&&(t<p.appear+.24||t>=p.start))return Math.min(3.16,p.appear+.28);
    if(['start','length','wipe'].includes(key))return p.start+p.length*.42;
    return t
 },
 normalize(p,key){if(key==='paper'&&!p.paperMix)p.paperMix=.5;if(key==='length')p.start=Math.min(p.start,+(3.2-p.length).toFixed(2));else p.length=Math.min(p.length,+(3.2-p.start).toFixed(2))},
 cut:p=>p.wipe==='off'?null:[p.start,Math.min(3.2,p.start+p.length)]};
