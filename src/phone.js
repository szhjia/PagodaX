// A phone can refuse orientation lock outside fullscreen. Keep CSS and
// pointer math in the same coordinate system until the viewport rotates.
const phone=matchMedia('(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 600px)');
const portrait=matchMedia('(orientation: portrait)');
const root=document.documentElement;
export function rotated() { return root.dataset.phone==='rotated'; }

export function localRect(element) {
  const {left,top,right,width,height}=element.getBoundingClientRect();
  return rotated()
    ? {left:top,top:innerWidth-right,width:height,height:width}
    : {left,top,width,height};
}
export function localPoint(event) {
  return rotated()?{x:event.clientY,y:innerWidth-event.clientX}:{x:event.clientX,y:event.clientY};
}

export function enableLandscape(){
  function align() {
    if(!phone.matches) delete root.dataset.phone;
    else root.dataset.phone=portrait.matches?'rotated':'landscape';
  }
  async function requestLandscape(){
    align();
    if(!phone.matches)return;
    try { await screen.orientation?.lock?.('landscape'); }
    catch { /* Layout is already landscape, including on iOS. */ }
  }
  requestLandscape();
  phone.addEventListener('change',requestLandscape);
  portrait.addEventListener('change',align);
  document.addEventListener('fullscreenchange',requestLandscape);
  return ()=>{
    phone.removeEventListener('change',requestLandscape);
    portrait.removeEventListener('change',align);
    document.removeEventListener('fullscreenchange',requestLandscape);
  };
}
