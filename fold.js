let fold=0,raf=0,goal=0;
const slow=window.matchMedia('(prefers-reduced-motion: reduce)');
function foldAt(f){
 fold=f;
 const smooth=v=>v*v*(3-2*v),angle=109*smooth(Math.min(f,1));
 const bend=angle<35?94+angle*.6:115-106*smooth((angle-35)/74);
 style.setProperty('--lift',angle+'deg');
 style.setProperty('--tuck',bend+'deg');
 style.setProperty('--splay',(116*smooth(Math.max(0,f-1)))+'deg');
}
function foldTo(f){
 if(f===goal&&raf)return;
 cancelAnimationFrame(raf);goal=f;
 if(slow.matches||Math.abs(f-fold)<.001){foldAt(f);raf=0;return}
 const start=performance.now(),begin=fold,ms=Math.abs(f-begin)*600;
 function move(time){
  let pct=Math.min(1,Math.max(0,(time-start)/ms));
  foldAt(begin+(f-begin)*pct);
  if(pct<1)raf=requestAnimationFrame(move);else raf=0;
 }
 raf=requestAnimationFrame(move);
}
