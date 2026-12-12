import { FEEDS, ANGLES, directorFeed } from './camera-control.js';
import { t, getLocale } from './i18n.js';

const families={ground:'pad',satellite:'chase',lunar:'moon',overhead:'moon'};
const numbers={ground:'01',chase:'02',satellite:'03',lunar:'04',pad:'05',earth:'06',moon:'07',overhead:'08'};
export function cameraDeck(root, control, onSelect) {
  const menu=document.getElementById('cam-menu'), angles=document.getElementById('angles');
  let previous='',lastFeed;
  function open(value){
    angles.hidden=!value;
    menu.setAttribute('aria-expanded',String(value));
  }
  function select(id){
    open(false);
    control.activate(id);
    if(id==='director') control.useAuto();
    onSelect();
  }
  menu.addEventListener('click',()=>open(angles.hidden));
  document.addEventListener('pointerdown',e=>{
    if(!angles.contains(e.target)&&!menu.contains(e.target)) open(false);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!angles.hidden){open(false);menu.focus();}
  });
  function addButton(parent,id){
    const primary=parent===root;
    const button=document.createElement('button');
    button.type='button';
    button.dataset.feed=id;
    button.disabled=true;
    button.innerHTML='<span></span><small></small>';
    button.querySelector('small').textContent=numbers[id]??'◈';
    button.addEventListener('click',()=>{
      select(id);
      if(!primary) menu.focus({preventScroll:true});
    });
    parent.append(button);
    return button;
  }
  // Both entry points recall the same framing, including on the return leg.
  const buttons=[...FEEDS.map(id=>addButton(root,id)),
    ...['pad',...ANGLES].map(id=>addButton(angles,id))];
  function direct(){ control.activate('director'); control.saved.clear(); control.useAuto(); open(false); }
  function update(frame) {
    const selection=control.current;
    const feed=selection==='director'?directorFeed(frame):selection;
    const shot={feed,selection,satellitePinned:selection==='satellite'||selection==='overhead'};
    const state=[selection,feed,frame.phase,getLocale()].join('/');
    if(previous===state) return shot;
    const continuous=[lastFeed,feed].every(f=>f==='satellite'||f==='lunar');
    if(selection==='director'&&lastFeed&&lastFeed!==feed&&!continuous) control.useAuto();
    lastFeed=feed;
    previous=state;
    for(const button of buttons) {
      const id=button.dataset.feed;
      const name=t('feed.'+id);
      button.setAttribute('aria-pressed',String(id===selection));
      button.dataset.live=String(id===feed||id===families[feed]);
      button.title=id==='director'?t('feed.auto'):t('feed.select',{feed:name});
      button.setAttribute('aria-label',button.title);
      button.querySelector('span').textContent=name;
    }
    menu.title=t('feed.more');
    menu.setAttribute('aria-label',menu.title);
    document.getElementById('camera-id').textContent='CAM '+numbers[feed];
    document.getElementById('camera-mode').textContent=t(feed==='ground'?'scene.cameraMode':feed==='moon'?'scene.moonView':'scene.'+feed);
    return shot;
  }
  return {direct,update,select};
}
