// One GL context: first a closed deformable paper mesh, then a two-texture ink reveal.
const vertex=`
attribute vec3 a;uniform float scale;
uniform vec4 pose;uniform vec4 rot;uniform float aspect;
varying vec2 uv;varying float light;varying float rim;
void main(){
  uv=vec2(a.x+.5,.5-a.y);
  float k=rot.w, s=sin(a.x*3.45+k), c=cos(a.x*3.45+k);
  float bend=rot.z;
  vec3 p=vec3(a.x,a.y/pose.w,bend*s+.027*bend*sin(8.*a.y+k)+a.z*.003);
  vec3 n=normalize(vec3(-3.45*bend*c,-.216*bend*cos(8.*a.y+k)*pose.w,1.));
  mat2 x=mat2(cos(rot.x),sin(rot.x),-sin(rot.x),cos(rot.x));
  mat2 y=mat2(cos(rot.y),sin(rot.y),-sin(rot.y),cos(rot.y));
  mat2 z=mat2(cos(pose.z),sin(pose.z),-sin(pose.z),cos(pose.z));
  p.yz=x*p.yz;p.xz=y*p.xz;p.xy=z*p.xy;n.yz=x*n.yz;n.xz=y*n.xz;n.xy=z*n.xy;
  light=.38+.84*abs(dot(n,normalize(vec3(-.32,.47,1.))));
  rim=a.z;
  float w=1.-p.z*.66;
  gl_Position=vec4((pose.xy+vec2(p.x/aspect,p.y)*scale)/w,-p.z,1.);
}`;
const frag=`precision mediump float;varying vec2 uv;varying float light;varying float rim;uniform sampler2D tex;
void main(){vec4 v=texture2D(tex,uv);if(v.a<.2)discard; gl_FragColor=vec4((abs(rim)<.99?vec3(.31,.27,.18):v.rgb)*light,1.);}`;
const flat=`attribute vec2 a; varying vec2 uv;void main(){uv=vec2(.5+.5*a.x,.5-.5*a.y);gl_Position=vec4(a,0.,1.);}`;
const ink=`precision highp float;
varying vec2 uv;uniform sampler2D oldFrame;uniform sampler2D newFrame;uniform float t;uniform float aspect;uniform vec4 fromFit;uniform vec4 toFit;
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float noise(vec2 p){
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),u.x),u.y);
}
vec3 sampleFit(sampler2D img,vec2 coord,vec4 fit){
 vec2 pos=coord*fit.xy+fit.zw;
 if(any(lessThan(pos,vec2(0.)))||any(greaterThan(pos,vec2(1.))))return vec3(.063,.067,.063);
 return texture2D(img,pos).rgb;
}
void main(){
 vec2 p=uv*vec2(max(3.,3.*aspect),max(3.,3./aspect));
 float n=.47*noise(p)+.28*noise(p*2.4)+.15*noise(p*5.8)+.07*noise(p*13.)+.03*noise(p*31.);
 float d=length((uv-vec2(.21,.58))*vec2(1.,.79))+.55*(n-.52);
 float e=mix(-.34,1.29,smoothstep(0.,1.,t))-d;
 
 
 vec3 a=sampleFit(oldFrame,uv,fromFit);
 vec3 b=sampleFit(newFrame,uv,toFit);
 vec3 rgb=mix(a,b,smoothstep(-.007,.007,e));
 rgb=mix(rgb,vec3(.036,.043,.038),1.-smoothstep(.016,.094,abs(e)));
 rgb=mix(rgb,vec3(.89,.87,.79),.67*(1.-smoothstep(.001,.007,abs(e+.019))));
 gl_FragColor=vec4(rgb,1.);
}`;
function mesh(){
 const arr=[];
 function quad(a,b,c,d){arr.push(...a,...b,...c,...a,...c,...d)}
 const X=40,Y=8;
 for(let i=0;i<X;i++)for(let j=0;j<Y;j++){
  const x=i/X-.5,y=j/Y-.5,u=x+1/X,v=y+1/Y;
  for(let z of [-1,1])quad([x,y,z],[u,y,z],[u,v,z],[x,v,z]);
  if(j===0)for(let q of [-.5,.5])quad([x,q,1],[u,q,1],[u,q,-1],[x,q,-1]);
  if(i===0)for(let q of [-.5,.5])quad([q,y,1],[q,v,1],[q,v,-1],[q,y,-1]);
 }
 return new Float32Array(arr)
}
export function projector(canvas){
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 if(reduce.matches)return null;
 const gl=canvas.getContext('webgl',{antialias:true,alpha:true,preserveDrawingBuffer:true});
 if(!gl)return null;
 function make(v,f,points,n,names){
  const prog=gl.createProgram();
  for(const [src,type] of [[v,gl.VERTEX_SHADER],[f,gl.FRAGMENT_SHADER]]){
   const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
   if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
   gl.attachShader(prog,sh);gl.deleteShader(sh);
  }
  gl.bindAttribLocation(prog,0,'a');gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
  const u={};for(let k of names.split(' '))u[k]=gl.getUniformLocation(prog,k);
  return {u,use(){gl.useProgram(prog);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,n,gl.FLOAT,false,0,0)},paint(){gl.drawArrays(gl.TRIANGLES,0,points.length/n)}};
 }
 const paper=make(vertex,frag,mesh(),3,'pose rot aspect scale tex');
 const flow=make(flat,ink,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),2,'t oldFrame newFrame aspect fromFit toFit');
 const tex=[gl.createTexture(),gl.createTexture()];
 function upload(i,img){
  gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex[i]);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  for(const a of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,a,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
 }
 let run=0,finish;
 const cancel=()=>{run++;if(finish)finish();finish=null};
 reduce.addEventListener('change',cancel);canvas.addEventListener('webglcontextlost',cancel);
 function animate(parent,duration,draw,end){
  cancel();if(reduce.matches||gl.isContextLost()){end();return}
  const token=run;parent.append(canvas);canvas.hidden=false;
  const w=parent.clientWidth,h=parent.clientHeight,s=Math.min(devicePixelRatio,1560/Math.max(w,h));
  canvas.width=Math.round(w*s);canvas.height=Math.round(h*s);gl.viewport(0,0,canvas.width,canvas.height);
  finish=()=>{canvas.hidden=true;end()};
  const start=performance.now();
  function frame(now){if(token!==run)return;const t=Math.max(0,(now-start)/duration);
   if(t>=1)return cancel();draw(t,w/h);requestAnimationFrame(frame)}
  frame(start)
 }
 function intro(parent,img,end){
  const u=paper.u,ratio=(img.videoWidth||img.width)/(img.videoHeight||img.height);
  upload(0,img);paper.use();gl.uniform1i(u.tex,0);gl.enable(gl.DEPTH_TEST);
  const N=innerWidth<750?13:30;
  animate(parent,2220,(t,aspect)=>{
   const peel=Math.min(1,Math.max(0,(t-.71)/.29)),fly=Math.min(1,t/.7);
   gl.clearColor(.055,.061,.056,peel>0?0:1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniform1f(u.aspect,aspect);
   function draw(x,y,z,size,rx,ry,bend,phase){
    gl.clear(gl.DEPTH_BUFFER_BIT);gl.uniform4f(u.pose,x,y,z,ratio);
    gl.uniform4f(u.rot,rx,ry,bend,phase);gl.uniform1f(u.scale,size);paper.paint();
   }
   for(let i=0;i<N;i++){
    const q=(t+.28-(i*13%31)*.018)*1.26;
    if(q<0||q>1.13)continue;
    draw(1.68-3.76*q+.46*Math.cos(i),(.64+.48*Math.abs(Math.cos(i*19)))*Math.sin(83*i+q*2.1)+.29-q*q,i+q*(i%2?3:-4),(.62+1.85*q*q)*(.6+.4*Math.cos(i*11)),i*1.7+q*6,Math.sin(i+q*7)*.74,.115,i+q*8)
   }
   const size=Math.max(2.84*ratio,aspect*2.96),p=peel*peel;
   draw(1.48*(1-fly)**1.7-p*3.5*size/aspect,.54*(1-fly)+p*1.58,-.65*(1-fly)+peel*.36,
     (.36+size*fly**3),3.7*(1-fly)**2-1.3*p,.89*(1-fly)+peel*1.17,.066+.18*peel,t*8);
   if(peel>0){gl.clearColor(0,0,0,0)}
  },end)
 }
 function reveal(parent,old,now,end){
  gl.disable(gl.DEPTH_TEST);flow.use();const u=flow.u;
  upload(0,old);gl.uniform1i(u.oldFrame,0);gl.uniform1i(u.newFrame,1);
  animate(parent,790,(t,aspect)=>{
    function fit(source,loc){const ratio=source.width/source.height,contain=(source.fit||getComputedStyle(source).objectFit)==='contain';
    const x=contain?Math.max(1,aspect/ratio):Math.min(1,aspect/ratio),y=contain?Math.max(1,ratio/aspect):Math.min(1,ratio/aspect);
    gl.uniform4f(loc,x,y,(1-x)*(contain?.5:aspect<1.2?.3:.5),(1-y)*(contain||aspect<1.2?.5:.34))}
    gl.uniform1f(u.aspect,aspect);fit(old,u.fromFit);fit(now,u.toFit);upload(1,now);gl.uniform1f(u.t,t);flow.paint();
  },end)
 }
 return {intro,reveal,cancel}
}
