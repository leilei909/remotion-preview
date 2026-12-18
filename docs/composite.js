// Self-contained A/B and baked-video renderer. Included with every generated folder.
const clamp=x=>Math.max(0,Math.min(1,x));
function cover(c,m,W,H,z=1,x=0,y=0){
 if(!m)return;
 const w=m.videoWidth||m.width,h=m.videoHeight||m.height,s=Math.max(W/w,H/h)*z;
 if(w*h)c.drawImage(m,(W-w*s)/2+x,(H-h*s)/2+y,w*s,h*s);
}
function builtIn(w,m){
 return (c,t,p)=>{
  const W=c.canvas.width,H=c.canvas.height;c.save();c.fillStyle='#101110';c.fillRect(0,0,W,H);
  if(w.type==='clip'){
   cover(c,m.base,W,H);c.globalAlpha=p.opacity;c.globalCompositeOperation=p.blend;
   c.filter='brightness('+p.light+') saturate('+p.sat+') contrast('+p.contrast+')';
   cover(c,m.clip,W,H,p.zoom,W*p.x/100,H*p.y/100);
   c.filter='none';c.globalAlpha=p.mix;c.fillStyle=p.tint;c.globalCompositeOperation='source-atop';c.fillRect(0,0,W,H);
  }else{
   let q=clamp((t/p.duration-.15)/.70);
   q=({smooth:q*q*(3-2*q),in:q**3,out:1-(1-q)**3,linear:q})[p.easing];
   const vertical=['up','down'].includes(p.direction),sign=['left','up'].includes(p.direction)?1:-1;
   const size=vertical?H:W, offset=(sign>0?1-q:q)*size, amt=p.intensity*Math.sin(q*Math.PI);
   const [a,b]=p.reverse?[m.b,m.a]:[m.a,m.b];
   const shift=n=>c.translate(vertical?0:n,vertical?n:0);
   c.save();shift(-sign*q*size*.18*p.intensity);
   cover(c,a,W,H,p.zoomA*(1+.35*q*p.intensity));c.restore();
   c.save();c.beginPath();
   if(vertical)c.rect(0,offset,W,sign*size);else c.rect(offset,0,sign*size,H);
   c.clip();shift(sign*(1-q)*size*p.intensity);
   cover(c,b,W,H,p.zoomB*(1+.25*amt));c.restore();
   if(amt>.001){
    const pad=size*.16*amt,g=vertical?c.createLinearGradient(0,offset-pad,0,offset+pad):c.createLinearGradient(offset-pad,0,offset+pad,0);
    g.addColorStop(0,'transparent');g.addColorStop(.5,'rgba(0,0,0,'+.48*amt+')');g.addColorStop(1,'transparent');
    c.fillStyle=g;c.fillRect(0,0,W,H);
   }
  }
  c.restore();
 };
}
export default {prepare(media,work){return builtIn(work,media)}};
