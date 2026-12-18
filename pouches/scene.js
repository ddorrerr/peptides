'use strict'
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
const lerp=(a,b,t)=>a+(b-a)*t
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const portrait=matchMedia('(max-aspect-ratio:4/5)')
let pouchGeometry
function models(canvas,stage){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'low-power'})
 if(!gl)return null
 const program=gl.createProgram()
 function shader(type,src){
  const sh=gl.createShader(type)
  gl.shaderSource(sh,src);gl.compileShader(sh)
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
  gl.attachShader(program,sh);gl.deleteShader(sh)
 }
 shader(gl.VERTEX_SHADER,`#version 300 es
 layout(location=0) in vec3 point;
 layout(location=1) in vec3 normal;
 layout(location=2) in vec2 tex;
 uniform mat3 rotation;
 uniform vec4 projection;
 out vec3 N;
 out vec2 uv;
 out vec3 P;
 void main(){
  P=rotation*point;
  float w=1.0-P.z*.142;
  gl_Position=vec4(projection.xy*w+P.xy*projection.zw,-P.z*.46,w);
  uv=tex;
  N=rotation*normal;
 }`)
 shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 uniform sampler2D art;
 uniform float foil;
 uniform float tint;
 uniform vec3 backdrop;
 in vec3 N;
 in vec3 P;
 in vec2 uv;
 out vec4 color;
 void main(){
  vec3 n=normalize(N);
  vec3 paper=texture(art,uv,foil*-.28).rgb;
  vec3 view=normalize(vec3(-P.xy,7.04-P.z));
  vec3 ray=reflect(-view,n);
  float key=max(0.,dot(n,normalize(vec3(-.46,.68,1.))));
  float light=.817+.208*key+0.031*P.y;
  float sheen=pow(max(0.,dot(ray,normalize(vec3(-.6,.5,1.)))),11.);
  float side=pow(1.-clamp(dot(n,view),0.,1.),3.);
  float lip=1.-smoothstep(.0006,.0042,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
  if(foil>.5){
   // A continuous ink film. Tight highlights follow the sealed border.
   vec2 inset=abs((uv-.5)*vec2(1.,16./11.))-vec2(.401,.62827);
   float edge=.099-(length(max(inset,0.))+min(max(inset.x,inset.y),0.));
   float sealed=1.-smoothstep(.054,.073,edge);
   float panel=1.-smoothstep(.01,.46,abs(ray.x+.23*ray.y+.45));
   float bounce=1.-smoothstep(.03,.37,abs(ray.x-.16*ray.y-.72));
   float flag=1.-smoothstep(.0,.42,abs(ray.x+.2*ray.y-.31));
   float visible=smoothstep(-.8,.36,ray.z);
   float silk=(panel*.089+bounce*.066+.036*sheen)*visible;
   float shoulder=smoothstep(.049,.083,edge)*(1.-smoothstep(.094,.20,edge));
   float card=1.-smoothstep(.00,.19,abs(ray.x+.21*ray.y+.058));
   float upper=1.-smoothstep(.00,.28,abs(ray.y+.22*ray.x-.54));
   float glint=(.073*card+.046*upper)*shoulder*visible;
   float line=smoothstep(.053,.060,edge)*(1.-smoothstep(.060,.070,edge));
   float weld=1.-smoothstep(.0,.006,abs(edge-.053));
   float grain=sin(uv.x*1180.)*sin(uv.y*1716.);
   paper*=.835+.182*key+.025*P.y-.044*flag*visible-.032*sealed;
   paper=mix(paper,vec3(.98,.99,1.),silk*(1.-.52*sealed)+.19*side+glint);
   paper+=vec3(.035*line-.024*weld-.034*lip+.008*grain*sealed);
  }else{
   paper*=light-.046*lip;
   paper+=vec3(.016*sheen+.044*side+.022*lip*key);
  }
  color=vec4(mix(paper,backdrop,tint),1.);
 }`)
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program)
 const backdrop=gl.getUniformLocation(program,'backdrop')
 gl.uniform3f(backdrop,241/255,239/255,234/255)
 const [rot,proj,foil,tint]=['rotation','projection','foil','tint'].map(name=>gl.getUniformLocation(program,name))
 const anis=gl.getExtension('EXT_texture_filter_anisotropic')
 function texture(name,color){
  const tx=gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,tx)
  if(name){
   const match=color?'[data-color="'+color+'"]':''
   const src=stage.querySelector('[data-art="'+name+'"]'+match)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src)
  }else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,246,231,255]))
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  if(anis)gl.texParameterf(gl.TEXTURE_2D,anis.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(anis.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
  gl.generateMipmap(gl.TEXTURE_2D)
  return tx
 }
 function mesh(cols,rows,point,contour){
  const nx=cols.length-1,ny=rows.length-1
  const vertices=[],triangles=[]
  // U moves to the right on each printed face, V goes down.
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   const [u,v]=contour?contour(cols[i],rows[j]):[cols[i],rows[j]]
   const p=point(u,v),d=.00018
   const ax=point(u-d,v),bx=point(u+d,v),ay=point(u,v-d),by=point(u,v+d)
   const [a,b,c]=bx.map((x,i)=>x-ax[i]),[l,m,n]=by.map((x,i)=>x-ay[i])
   const X=m*c-n*b,Y=n*a-l*c,Z=l*b-m*a,r=1/(Math.hypot(X,Y,Z)||1)
   const k=vertices.length/8
   vertices.push(...p,X*r,Y*r,Z*r,u,v)
   if(i&&j)triangles.push(k-nx-2,k-1,k,k,k-nx-1,k-nx-2)
  }
  return {vertices:new Float32Array(vertices),triangles:new Uint16Array(triangles)}
 }
 function upload({vertices,triangles}){
  const vao=gl.createVertexArray()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW)
  for(const [index,dim,offset] of [[0,3,0],[1,3,12],[2,2,24]]){
   gl.enableVertexAttribArray(index)
   gl.vertexAttribPointer(index,dim,gl.FLOAT,false,32,offset)
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,triangles,gl.STATIC_DRAW)
  gl.bindVertexArray(null)
  return {vao,count:triangles.length}
 }
 const a=165/115,d=19/115
 const box=stage.querySelector('.carton')?[
  ['front',(u,v)=>[u-.5,(.5-v)*a,d/2]],
  ['back',(u,v)=>[.5-u,(.5-v)*a,-d/2]],
  ['steps',(u,v)=>[.5,(.5-v)*a,(.5-u)*d]],
  ['left',(u,v)=>[-.5,(.5-v)*a,(u-.5)*d]],
  ['top',(u,v)=>[u-.5,a/2,(v-.5)*d]],
  [null,(u,v)=>[u-.5,-a/2,(.5-v)*d]]
 ].map(([name,fn])=>({...upload(mesh([0,1],[0,1],fn)),tex:texture(name)})):null
 // Concentrate vertices in the curved corners, the seal and the two tear cuts.
 // The printed centre stays on a wider grid. Both faces meet on one contour.
 function samples(span){
  const edge=[0,.0009,.0026,.006,.010]
  function to(end,n){
   const start=edge[edge.length-1]
   for(let k=1;k<=n;k++)edge.push(start+(end-start)*k/n)
  }
  to(.055,11);to(.092,8);to(.13,4)
  if(span>1){to(.174,14);to(.24,6)}
  else to(.24,10)
  to(span*.5,Math.ceil((span*.5-.24)/.020))
  return edge.concat(edge.slice(0,-1).reverse().map(d=>span-d)).map(d=>d/span)
 }
 const radius=.055,aspect=16/11
 function tear(v){
  const a=(v-.1045)*aspect
  return .021*(1-ease(.0001,.0195,Math.abs(a)))
 }
 function outline(u,v){
  const x=u-.5,y=(v-.5)*aspect
  const dx=.5-Math.abs(x),dy=aspect/2-Math.abs(y)
  if(dx<radius&&dy<radius){
   // A quarter-circle with a horizontal tangent at its top and a vertical one at its side.
   const a=1-dx/radius,b=1-dy/radius
   const px=.5-radius+radius*a*Math.sqrt(1-.5*b*b)
   const py=aspect/2-radius+radius*b*Math.sqrt(1-.5*a*a)
   return [.5+Math.sign(x)*px,.5+Math.sign(y)*py/aspect]
  }
  return [u-Math.sign(x)*tear(v)*(1-ease(0,.084,dx)),v]
 }
 function pouchFace(side){
  // Smoothly inflate the film inward from a narrow, flat heat seal.
  function shoulder(d){
   const t=Math.max(0,d-.060)/.071
   return t*t/(1+t*t)
  }
  function gather(s,q){
   return q*(1-q)*(.0065*Math.sin(17*s+2.4*q)+.0038*Math.sin(26*s-2*q+1.6))
  }
  // The heat seal pulls the film into small diagonal folds near the corners.
  function tuck(dx,dy){
   const t=dx+dy
   const s=(dy-dx*(1.06+.11*Math.sin(t*11)))/(.012+.075*t)
   return .0057*Math.exp(-s*s-((t-.235)**2)/.012)
  }
  return (u,v)=>{
   const x=(u-.5)*side,y=(.5-v)*aspect
   const dx=.5-Math.abs(x),dy=aspect/2-Math.abs(y)
   const edge=dx<radius&&dy<radius
    ? radius-Math.hypot(radius-dx,radius-dy)
    : Math.min(dx-tear(v),dy)
   const rim=.00145*Math.sqrt(Math.max(0,1-clamp(1-edge/.0032)**2))
   const a=shoulder(dx),b=shoulder(dy)
   const cushion=a*b*(.030+.019*(1-4*x*x)*(1-1.87*y*y))
   const relief=b*gather(y+.64*x,a)+a*gather(x-.72*y,b)
   const crease=a*b*tuck(dx,dy)
   const bow=.010*(1-4*x*x)+.013*x*y+.003*Math.sin(4.9*y+3.1*x)
   return [x,y,bow+side*(rim+cushion+relief-crease)]
  }
 }
 const all=[box]
 if(stage.querySelector('.pouch')){
  if(!pouchGeometry){
   const cols=samples(1),rows=samples(aspect)
   pouchGeometry=[1,-1].map(side=>mesh(cols,rows,pouchFace(side),outline))
  }
  const faces=pouchGeometry.map(upload)
  for(const label of ['A','B']){
   all.push(faces.map((part,i)=>{
    const key=(i?'sachet':'pouch')+label
    const cream=texture(key,'cream'),blue=texture(key,'blue')
    const creamArt=stage.querySelector('[data-art="'+key+'"][data-color="cream"]')
    return {...part,get tex(){return creamArt.hidden?blue:cream}}
   }))
  }
 }
 gl.enable(gl.DEPTH_TEST)
 gl.enable(gl.CULL_FACE)
 gl.clearColor(0,0,0,0)
 function paint(views,W,H){
  const res=Math.min(Math.max(1.65,devicePixelRatio||1),2.5,2400/(1.26*W),2600/(1.24*H))
  const cx=Math.round(W*1.26*res),cy=Math.round(H*1.24*res)
  if(canvas.width!==cx||canvas.height!==cy){canvas.width=cx;canvas.height=cy;gl.viewport(0,0,cx,cy)}
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  for(const {x,y,width,yaw,pitch,roll,dim,index} of views){
   // The pieces are suspended at different depths and can be turned independently.
   gl.clear(gl.DEPTH_BUFFER_BIT)
   const A=Math.cos(yaw),B=Math.sin(yaw),C=Math.cos(pitch),D=Math.sin(pitch),E=Math.cos(roll),F=Math.sin(roll)
   gl.uniformMatrix3fv(rot,false,[E*A-F*D*B,F*A+E*D*B,-C*B,-F*C,E*C,D,E*B+F*D*A,F*B-E*D*A,C*A])
   gl.uniform4f(proj,(x-.5)*2/1.26,(.5-y)*2/1.24,width*2/1.26,width*W*2/(1.24*H))
   gl.uniform1f(foil,index===0?0:1)
   gl.uniform1f(tint,dim)
   for(const face of all[index]){
    gl.bindTexture(gl.TEXTURE_2D,face.tex)
    gl.bindVertexArray(face.vao)
    gl.drawElements(gl.TRIANGLES,face.count,gl.UNSIGNED_SHORT,0)
   }
  }
  gl.bindVertexArray(null)
 }
 return paint
}

// The floating carton, sachets and their hit areas share a single coordinate system.
function mount(stage){
 const root=stage.closest('main'),canvas=stage.querySelector('canvas')
 const limit=(v,lo,hi)=>Math.max(lo,Math.min(hi,v)),PI=Math.PI
 let frame=0,last=0,paint=null,gesture=null,focus=null
 const pieces=[...stage.querySelectorAll('.piece')].map((el,index)=>{
  const shade=document.createElement('div')
  shade.className='shade';stage.append(shade)
  const yaw=[-.51,.34,-.31][index],pitch=[.17,-.09,.11][index],roll=[.037,.13,-.12][index]
  return {index,el,shade,yaw,pitch,roll,spin:0,drift:0,glide:1,until:0,size:0,zoom:0,
   faces:[...el.querySelectorAll('.obface,.foilside')]}
 })
 function request(){
  if(!frame&&!document.hidden)frame=requestAnimationFrame(draw)
 }
 // Keep the camera, focus and each pack’s orientation when the print changes.
 const picker=document.querySelector('.picker')
 function selectPair(){
  const choice=picker.querySelector('input:checked').value
  for(const p of pieces){
   if(!p.index)continue
   const color=choice==='mixed'?(p.index===1?'cream':'blue'):choice
   for(const im of p.el.querySelectorAll('[data-color]'))im.hidden=im.dataset.color!==color
  }
  request()
 }
 picker.addEventListener('change',selectPair)
 selectPair()
 async function prepare(){
  try{
   await Promise.all([...stage.querySelectorAll('img')].map(im=>im.decode()))
   paint=models(canvas,stage)
  }catch(err){console.warn('Using the CSS model',err.message)}
  request()
 }
 canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();paint=null;stage.classList.remove('drawn');request()
 })
 canvas.addEventListener('webglcontextrestored',prepare)
 function cssModel(v){
  const {el,yaw,pitch,roll,index,faces,dim}=v
  const pose='rotateZ('+(-roll)+'rad) rotateX('+(-pitch)+'rad) rotateY('+yaw+'rad)'
  el.style.setProperty(index?'--pose':'--orbit',pose)
  el.style.opacity=1-dim
  const front=Math.cos(yaw)*Math.cos(pitch),right=-Math.sin(yaw)*Math.cos(pitch),top=Math.sin(pitch)
  const normals=index?[front,-front]:[front,right,-front,-right,top,-top]
  faces.forEach((face,i)=>face.style.visibility=normals[i]>1e-5?'visible':'hidden')
 }
 function choose(obj){
  focus=focus===obj?null:obj
  for(const p of pieces){
   p.el.setAttribute('aria-pressed',String(p===focus))
   p.spin=0;p.until=performance.now()+2600
  }
  request()
 }
 function draw(now){
  frame=0
  const W=stage.clientWidth,H=stage.clientHeight,run=!reduced.matches,phone=portrait.matches
  if(document.hidden||!W||!H){last=0;return}
  const dt=last?limit((now-last)*.001,.001,.065):.017
  if(last&&run&&!gesture&&!focus&&dt<.019&&pieces.every(p=>!p.zoom)){request();return}
  last=now
  const views=[]
  let max=0,settling=false
  for(const p of pieces){
   const to=p===focus?1:0
   if(!run||Math.abs(to-p.zoom)<.0008)p.zoom=to
   else{p.zoom+=(to-p.zoom)*(1-Math.exp(-dt*8.4));settling=true}
   max=Math.max(max,p.zoom)
  }
  for(const p of pieces){
   const {index:i,zoom:z,shade,el}=p,phase=i*2.4
   const held=gesture&&gesture.held.includes(p),dim=Math.max(0,max-z)
   if(held)p.glide=0
   else if(run){
    p.glide=Math.min(1,p.glide+dt*2.6)
    p.drift+=dt*ease(0,1,p.glide)
    if(Math.abs(p.spin)>.003){p.yaw+=p.spin*dt;p.spin*=Math.exp(-dt*5.8)}
    if(i===0&&focus!==p){
     p.yaw+=dt*(.183-.096*Math.cos(p.yaw))*(1-.6*dim)*ease(p.until,p.until+1250,now)
    }
   }
   const a=p.drift,motion=run?1:0
   const yaw=p.yaw+motion*lerp(i?.142:0,.096,z)*Math.sin(.55*a+phase)
   const pitch=p.pitch+motion*lerp(.037,.032,z)*Math.sin(.67*a+.76*phase)
   const roll=p.roll*(1-z*.94)+motion*lerp(.026,.017,z)*Math.sin(.43*a+.91*phase)
   const base=phone?(i?.414:.476):(i?.303:.426)
   const close=phone?.88:Math.min(.74,.624*H/W)
   const width=lerp(base,close,z)*(1-.33*dim)
   const dx=phone?.247:.417
   const x=lerp(i?.5+(i===1?-1:1)*(dx+.043*dim):.5,.5,z)
   const rest=lerp((phone?[.246,.692,.732]:[.48,.398,.558])[i],.495,z)
   const y=rest+motion*(phone?.008:.013)*Math.sin(.87*a+phase)
   const stack=z>.009?4:i===0?3:i
   const projected=Math.max(.22,Math.abs(Math.cos(yaw))+(i?.092:.165)*Math.abs(Math.sin(yaw)))
   p.size=width*W
   el.style.width=width*100+'%';el.style.left=x*100+'%';el.style.top=y*100+'%'
   el.style.zIndex=stack;el.style.pointerEvents=dim>.65?'none':''
   el.style.clipPath='inset(-6% '+Math.max(0,(1-projected)*50-9)+'%)'
   const ground=(phone?[48,92.5,96.5]:[94,84,92])[i]
   shade.style.width=width*100*(.55+.71*projected)+'%'
   shade.style.left=(x+.015)*100+'%';shade.style.top=ground+'%'
   shade.style.opacity=(1-ease(0,.74,dim))*(1-.83*z)*(i?.56:phone?.55:.9)
   views.push({...p,yaw,pitch,roll,x,y,width,stack,dim:ease(0,.74,dim)})
  }
  views.sort((a,b)=>a.stack-b.stack)
  if(paint){
   paint(views.filter(v=>v.dim<1),W,H);stage.classList.add('drawn')
   for(const p of pieces)p.el.style.removeProperty('opacity')
  }else for(const v of views)cssModel(v)
  if(run||settling)request()
 }
 // Hold a pack to inspect it. The empty space turns all three in unison.
 root.addEventListener('pointerdown',e=>{
  if(gesture||e.button!==0)return
  const picked=pieces.find(p=>p.el.contains(e.target))||null
  const held=picked?[picked]:pieces
  for(const p of held)p.spin=0
  gesture={held,picked,id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp,moved:false}
  root.setPointerCapture(e.pointerId);request()
 })
 root.addEventListener('pointermove',e=>{
  const g=gesture
  if(!g||g.id!==e.pointerId)return
  const dx=e.clientX-g.x,dy=e.clientY-g.y
  if(!g.moved&&Math.hypot(dx,dy)<5)return
  g.moved=true
  const reach=Math.max(116,g.picked?g.picked.size:stage.clientWidth*(portrait.matches?.59:.48))
  const turn=dx*PI/reach
  for(const p of g.held){
   p.yaw+=turn;p.pitch=limit(p.pitch+dy*1.52/reach,-1.32,1.32)
   p.spin=limit(turn*610/Math.max(8,e.timeStamp-g.t),-2.6,2.6)
  }
  g.x=e.clientX;g.y=e.clientY;g.t=e.timeStamp;request()
 })
 for(const type of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(type,e=>{
  const g=gesture
  if(!g||g.id!==e.pointerId)return
  gesture=null
  if(type==='pointerup'&&!g.moved)choose(g.picked)
  for(const p of g.held){
   if(type!=='pointerup'||e.timeStamp-g.t>90||reduced.matches)p.spin=0
   p.until=performance.now()+2900
  }
  request()
 })
 for(const p of pieces){
  p.el.addEventListener('click',e=>{if(!e.detail)choose(p)})
  p.el.addEventListener('keydown',e=>{
   if(e.key==='Enter'||e.key===' '){if(!e.repeat)choose(p)}
   else if(e.key==='ArrowLeft'||e.key==='ArrowRight')p.yaw+=e.key==='ArrowLeft'?-.26:.26
   else if(e.key==='ArrowUp'||e.key==='ArrowDown')p.pitch=limit(p.pitch+(e.key==='ArrowUp'?-.13:.13),-1.32,1.32)
   else if(e.key==='Home'){p.yaw=0;p.pitch=0}
   else return
   e.preventDefault();p.until=performance.now()+3400;p.spin=0;request()
  })
 }
 document.addEventListener('keydown',e=>{if(e.key==='Escape')choose(null)})
 new ResizeObserver(request).observe(stage)
 for(const query of [portrait,reduced])query.addEventListener('change',request)
 document.addEventListener('visibilitychange',()=>{last=0;request()})
 root.addEventListener('dblclick',e=>e.preventDefault())
 request();prepare()
}
mount(document.querySelector('.packshot'))
