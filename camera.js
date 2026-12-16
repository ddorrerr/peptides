"use strict";

// All input uses the same camera, in screen pixels relative to the stage centre.
function cartonCamera(stage,{pause,rotate,changed}) {
 const scene=stage.querySelector('.scene');
 const surfaces=scene.querySelectorAll('.side,.tuck,.flap');
 const pointers=new Map();
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 const origin={x:0,y:0}, home={...origin,zoom:1};
 let view=home, rect, limits, drag, trackpad, pinched=false;

 function point(e) {
  return {x:e.clientX-rect.left-rect.width/2,y:e.clientY-rect.top-rect.height/2};
 }
 // Measure the projected faces once per angle. A narrow spine needs less pan
 // range than a full front, and the open lid extends beyond the top edge.
 function bounds() {
  const boxes=Array.from(surfaces,s=>s.getBoundingClientRect());
  const cx=rect.left+rect.width/2+view.x, cy=rect.top+rect.height/2+view.y;
  return {
   left:Math.min(rect.width/2,Math.max(...boxes.map(b=>cx-b.left))/view.zoom),
   right:Math.min(rect.width/2,Math.max(...boxes.map(b=>b.right-cx))/view.zoom),
   top:Math.min(rect.height/2,Math.max(...boxes.map(b=>cy-b.top))/view.zoom),
   bottom:Math.min(rect.height/2,Math.max(...boxes.map(b=>b.bottom-cy))/view.zoom)
  };
 }
 function apply(zoom,x,y) {
  if(zoom===1) {
   limits=null;
   x=y=0;
  } else {
   if(!limits) limits=bounds();
   x=clamp(x,-limits.right*(zoom-1),limits.left*(zoom-1));
   y=clamp(y,-limits.bottom*(zoom-1),limits.top*(zoom-1));
  }
  const resized=zoom!==view.zoom;
  view={zoom,x,y};
  scene.style.setProperty('--pan-x',x+'px');
  scene.style.setProperty('--pan-y',y+'px');
  if(resized) {
   scene.style.setProperty('--zoom',zoom);
   changed(zoom);
  }
 }
 // Keep the point under the cursor or between the fingers in the same place.
 function focus(from,target,anchor=origin,to=anchor) {
  const zoom=target<1.00001?1:Math.min(target,5), ratio=zoom/from.zoom;
  apply(zoom,to.x-(anchor.x-from.x)*ratio,to.y-(anchor.y-from.y)*ratio);
 }
 function fit() {apply(1,0,0)}
 function toggle(at=origin) {
  pause();
  if(view.zoom>1) fit(); else focus(view,2,at);
 }
 function contact() {
  const [a,b]=pointers.values();
  if(!b) return {centre:a,view};
  return {centre:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},
          distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),view};
 }
 function resize() {
  rect=stage.getBoundingClientRect();
  limits=null;
  if(view.zoom>1) apply(view.zoom,view.x,view.y);
 }
 stage.addEventListener('pointerdown',e=>{
  if(e.button!==0||pointers.size>=2) return;
  if(!pointers.size) {
   pause();
   rect=stage.getBoundingClientRect();
   stage.classList.add('drag');
  } else pinched=true;
  trackpad=null;
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,point(e));
  drag=contact();
 });
 stage.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId)) return;
  const p=point(e);
  pointers.set(e.pointerId,p);
  if(pointers.size===2) {
   const pair=contact();
   focus(drag.view,drag.view.zoom*pair.distance/drag.distance,drag.centre,pair.centre);
  } else if(drag.view.zoom>1) {
   focus(drag.view,drag.view.zoom,drag.centre,p);
  } else if(!pinched) {
   const dx=p.x-drag.centre.x,dy=p.y-drag.centre.y;
   if(e.pointerType==='touch'&&Math.hypot(dx,dy)<2) return;
   rotate(dx,dy);
   drag=contact();
  }
 });
 function release(e) {
  if(!pointers.delete(e.pointerId)) return;
  if(pointers.size) drag=contact();
  else {
   drag=null;
   pinched=false;
   stage.classList.remove('drag');
  }
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture']) stage.addEventListener(name,release);

 stage.addEventListener('wheel',e=>{
  e.preventDefault();
  if(pointers.size||trackpad||!e.deltaY) return;
  pause();
  rect=stage.getBoundingClientRect();
  const units=e.deltaMode===1?16:e.deltaMode===2?rect.height:1;
  const delta=-e.deltaY*units*(e.ctrlKey ? .01 : .0025);
  focus(view,view.zoom*Math.exp(clamp(delta,-.6,.6)),point(e));
 },{passive:false});

 // Mac Safari sends trackpad pinches as gestures. Touchscreens already supply
 // two pointers, so never magnify the same gesture a second time.
 stage.addEventListener('gesturestart',e=>{
  e.preventDefault();
  if(pointers.size) return;
  pause();
  rect=stage.getBoundingClientRect();
  trackpad={view,anchor:Number.isFinite(e.clientX)?point(e):origin};
 },{passive:false});
 stage.addEventListener('gesturechange',e=>{
  e.preventDefault();
  if(trackpad&&!pointers.size) focus(trackpad.view,trackpad.view.zoom*e.scale,trackpad.anchor);
 },{passive:false});
 stage.addEventListener('gestureend',()=>{trackpad=null});
 stage.addEventListener('dblclick',e=>toggle(point(e)));
 stage.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey) return;
  const key=e.key, arrows={ArrowLeft:[1,0],ArrowRight:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
  if(!['+','=','-','0'].includes(key)&&!arrows[key]) return;
  e.preventDefault();
  pause();
  if(key==='0') return fit();
  if(!arrows[key]) return focus(view,view.zoom*(key==='-'?1/1.25:1.25));
  const [x,y]=arrows[key];
  if(view.zoom>1) apply(view.zoom,view.x+60*x,view.y+60*y);
  else rotate(-15*x,-10*y,true);
 });
 return {fit,toggle,resize,get zoom(){return view.zoom}};
}
