"use strict";
const by=id=>document.getElementById(id), qs=s=>document.querySelector(s);
const style=document.documentElement.style, stage=qs('.stage'), nav=document.querySelectorAll('nav button'), pose={y:-32,x:-13,l:0};
let animation=0,turn=false,drag=null,hinge=0,pack=false,backPouch=false, face=false,product=0, viewIndex=0,boxWidth=0,boxHeight=0;
const lerp=(a,b,t)=>a+(b-a)*t, ease=t=>t*t*(3-2*t);
function render(){
 const y=pose.y,x=pose.x,l=pose.l,rad=y*Math.PI/180;
 const back=Math.cos(rad)<-.001;
 if(face!==back){face=back;qs('#flip span').textContent=back?'Front':'Back'}
 const lift=Math.min(l,1),opened=Math.max(0,l-1);
 style.setProperty('--spin',y+'deg');
 style.setProperty('--tilt',x+'deg');
 style.setProperty('--scale',Math.min(boxWidth/(687+90*opened),boxHeight/(985+110*lift),1.75));
 style.setProperty('--drop',Math.max(0,Math.sin(-x*Math.PI/90))*75*lift+'px');
 style.setProperty('--skew',(-Math.sin(rad*2)*9)+'deg');
 style.setProperty('--foot',String(.19+.88*Math.abs(Math.cos(rad))));
 by('shade').style.opacity=String(Math.max(0,1-Math.abs(x+8)/22));
 foldAt(l);
}
function measure(){boxWidth=stage.clientWidth;boxHeight=stage.clientHeight;if(boxWidth&&boxHeight)render()}
new ResizeObserver(measure).observe(stage);measure();
function stopped(){
 cancelAnimationFrame(animation);
 turn=false;
 by('spin').setAttribute('aria-pressed','false');
 by('spin').setAttribute('aria-label','Spin carton');
 qs('#spin span').textContent='Spin';
}
function hint(){
 by('hint').textContent=pack?'Tap a pouch to read its label':turn?'Drag to take over':hinge===1?'See the flaps or drag to turn the carton':hinge===2?'Drag to look inside':'Drag to turn the carton';
}
function setLid(n){
 hinge=n;
 qs('#lid span').textContent=['Open lid','Flaps','Close lid'][n];
 by('lid').setAttribute('aria-label',['Open lid','Open flaps','Close lid'][n]);
 by('lid').classList.toggle('active',!!n);
 hint();
}
function move(y,x,l,ms=780,then=null){
 stopped();setLid(l);
 const from={...pose},end=y+360*Math.round((from.y-y)/360),started=performance.now();
 function update(t){
  const s=slow.matches?1:Math.min(1,Math.max(0,(t-started)/ms)),p=ease(s);
  pose.y=lerp(from.y,end,p);pose.x=lerp(from.x,x,p);
  const phase=l>from.l?Math.max(0,(s-.26)/.74):Math.min(1,s*1.42);
  pose.l=lerp(from.l,l,phase);render();
  if(s<1)animation=requestAnimationFrame(update);else if(then)then();
 }
 update(started)
}
by('flip').onclick=()=>move(face?0:180,0,0,900);
by('lid').onclick=()=>hinge===0?move(157,-47,1,1080):hinge===1?move(169,-51,2,720):move(-32,-13,0,1260);
by('spin').onclick=()=>{
 if(turn){stopped();hint();return}
 function on(){
  turn=true;hint();by('spin').setAttribute('aria-pressed','true');by('spin').setAttribute('aria-label','Pause rotation');qs('#spin span').textContent='Pause'
 }
 function start(){
  on();let then=performance.now();
  function frame(t){pose.y-=Math.min(50,t-then)*.026;then=t;render();animation=requestAnimationFrame(frame)}
  animation=requestAnimationFrame(frame)
 }
 stopped();
 if(pose.l||Math.abs(pose.x+10)>9){move(pose.y,-10,0,640,start);on()}else start()
};
stage.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return;
 stopped();hint();
 stage.setPointerCapture(e.pointerId);stage.classList.add('drag');
 drag={x:e.clientX,y:e.clientY,yaw:pose.y,tilt:pose.x,id:e.pointerId}
});
stage.addEventListener('pointermove',e=>{
 if(!drag||e.pointerId!==drag.id)return;
 pose.y=drag.yaw+(e.clientX-drag.x)*Math.max(.43,194/Math.min(480,boxWidth));
 pose.x=Math.max(-90,Math.min(90,drag.tilt-(e.clientY-drag.y)*.39));render();
});
function release(e){
 if(!drag||e.pointerId!==drag.id)return;
 stage.classList.remove('drag');drag=null;
 if(pose.l!==hinge)move(pose.y,pose.x,hinge,500)
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(name,release);
stage.onkeydown=e=>{
 if(e.key==='Home'){e.preventDefault();move(-32,-13,0);return}
 if(!e.key.startsWith('Arrow'))return;
 e.preventDefault();stopped();hint();
 pose.y+=e.key==='ArrowLeft'?-15:e.key==='ArrowRight'?15:0;
 pose.x=Math.min(90,Math.max(-90,pose.x+(e.key==='ArrowDown'?10:e.key==='ArrowUp'?-10:0)));render()
};
for(const b of nav)b.onclick=()=>{
 const p=b.dataset.tab==='pouch';
 for(const n of nav)n.setAttribute('aria-pressed',n===b?'true':'false');
 stopped();stage.hidden=by('tools').hidden=p;by('pouches').hidden=by('pouchtools').hidden=!p;
 pack=p;if(!pack){measure();move(-32,-13,0,720)}else setPouches(false);hint();
};
function setPouches(back){
 backPouch=back;by('pouches').classList.toggle('showback',back);
 by('pflip').textContent=back?'See fronts':'See backs';
}
by('pflip').onclick=()=>setPouches(!backPouch);
const page=qs('.page'),detail=by('detail'),inspect=by('inspect');
function zoomed(big){
 page.classList.toggle('big',big);by('mag').textContent=big?'Fit':'Zoom in';
 page.scrollTo(0,0)
}
function panel(){
 let labels=['front','steps','back','left','top'],names=['Carton front','Patch counts','Carton back','Name panel','Lid'];
 const label=product?'label'+product+(viewIndex?'r':''):labels[viewIndex];
 detail.alt=product?'Step 0'+product+' label '+(viewIndex?'back':'front'):names[viewIndex];
 detail.classList.toggle('label',!!product||viewIndex===1||viewIndex===3);
 detail.classList.toggle('thin',!product&&(viewIndex===1||viewIndex===3));
 detail.classList.toggle('wide',!product&&viewIndex===4);
 detail.src=label+'.png';by('other').textContent=viewIndex?'Front':'Back';
 if(!inspect.open)inspect.showModal();zoomed(false);
}
by('zoom').onclick=()=>{
 stopped();hint();product=0;
 viewIndex=Math.abs(pose.x)>69&&pose.x<0?4:((Math.round(-pose.y/90)%4)+4)%4;
 panel()
};
stage.ondblclick=()=>by('zoom').click();
by('other').onclick=()=>{viewIndex=+(!viewIndex);panel()};
by('mag').onclick=()=>zoomed(!page.classList.contains('big'));
detail.onclick=e=>{
 const r=detail.getBoundingClientRect(),u=(e.clientX-r.left)/r.width,v=(e.clientY-r.top)/r.height;
 const big=!page.classList.contains('big');zoomed(big);
 if(big)page.scrollTo(u*detail.clientWidth-page.clientWidth/2,v*detail.clientHeight-page.clientHeight/2)
};
document.querySelectorAll('[data-sheet]').forEach(btn=>btn.onclick=()=>{
 product=+btn.dataset.sheet;viewIndex=+backPouch;panel()
});
document.querySelectorAll('dialog').forEach(d=>{
 d.querySelector('[data-close]').onclick=()=>d.close();
 d.onclick=e=>{if(e.target===d){let b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()}}
});
const url=new URL('./',location.href).href;
by('address').value=url;by('wa').href='https://wa.me/?text='+encodeURIComponent('Peptides on Peptides · Optimal Beauty\n'+url);
by('share').onclick=async()=>{
 if(navigator.share&&matchMedia('(pointer:coarse)').matches){
  try{await navigator.share({title:document.title,url});return}catch(e){if(e.name==='AbortError')return}
 }
 by('copy').textContent='Copy link';by('links').showModal()
};
by('address').onclick=e=>e.target.select();
by('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(url);by('copy').textContent='Copied'}
 catch{by('address').focus();by('address').select();by('copy').textContent='Link selected'}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&turn){stopped();hint()}});
