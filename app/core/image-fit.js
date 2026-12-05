/* Pure image fitting geometry for the background creator. */
export function imageFit(sw,sh,dw,dh,{mode='cover',zoom=1,x=0.5,y=0.5}={}) {
  if(![sw,sh,dw,dh].every(v=>Number.isFinite(v)&&v>0)||!['cover','contain','stretch'].includes(mode)||!Number.isFinite(zoom)||zoom<1||zoom>3||![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=1)) throw new Error('Invalid image fitting options');
  if(mode==='stretch')return {x:0,y:0,w:dw,h:dh};
  const scale=(mode==='cover'?Math.max(dw/sw,dh/sh):Math.min(dw/sw,dh/sh))*zoom;
  const w=sw*scale,h=sh*scale;
  return {x:(dw-w)*x,y:(dh-h)*y,w,h};
}
