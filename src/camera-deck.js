import { FEEDS, cameraView, directorFeed } from './camera-control.js';
import { t, getLocale } from './i18n.js';

export function cameraDeck(root, control, onSelect) {
  let selection='director', previous='', lastFeed;
  const buttons = FEEDS.map((feed,index) => {
    const button=document.createElement('button');
    button.type='button';
    button.disabled=true;
    button.dataset.feed=feed;
    button.innerHTML='<span></span><small></small>';
    button.querySelector('small').textContent=index?'0'+index:'◈';
    button.addEventListener('click',()=>{
      if (button.hidden) return;
      selection=feed;
      control.useAuto();
      onSelect();
    });
    root.append(button);
    return button;
  });
  function direct() {
    selection='director';
    control.useAuto();
  }
  function update(frame) {
    if (!cameraView(selection,frame)) direct();
    const feed=selection==='director'?directorFeed(frame):selection;
    const shot={feed, satellitePinned:selection==='satellite'};
    const state=[selection,feed,frame.phase,getLocale()].join('/');
    if(previous===state) return shot;
    const continuous=(lastFeed==='satellite' && feed==='lunar') || (lastFeed==='lunar' && feed==='satellite');
    if(lastFeed && lastFeed!==feed && !continuous) control.useAuto();
    lastFeed=feed;
    previous=state;
    buttons.forEach(button=>{
      const id=button.dataset.feed, view=cameraView(id,frame);
      if(!view && button===document.activeElement) buttons[0].focus({preventScroll:true});
      button.hidden=!view;
      button.setAttribute('aria-pressed',String(id===selection));
      button.dataset.live=String(id===feed);
      if(!view) return;
      const name=t('feed.'+view);
      const title=id==='director'?t('feed.auto'):t('feed.select',{feed:name});
      button.title=title;
      button.setAttribute('aria-label',title);
      button.querySelector('span').textContent=name;
    });
    document.getElementById('camera-id').textContent='CAM 0'+FEEDS.indexOf(feed);
    document.getElementById('camera-mode').textContent=t(feed==='ground'?'scene.cameraMode':'scene.'+cameraView(feed,frame));
    return shot;
  }
  return {direct,update};
}
