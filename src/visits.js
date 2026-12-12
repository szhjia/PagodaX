import {t} from './i18n.js';
import {formatMissionTime} from './flight.js';

export function visits(deck,reset,notify){
  const pin=document.getElementById('site-pin'), locate=document.getElementById('locate');
  const stamps=new Set();
  let body;
  for(const id of ['earth','moon']){
    try { if(localStorage.getItem('pagodax.stamp.'+id)) stamps.add(id); } catch { /* session only */ }
  }
  pin.onclick=()=>{
    if(!body)return;
    const id=body;
    stamps.add(id);
    try {localStorage.setItem('pagodax.stamp.'+id,'1');}catch { /* session only */ }
    deck.select(id==='earth'?'pad':'lunar');
    notify(t('site.stamp',{site:t('site.'+id)}));
    document.getElementById('stage').focus({preventScroll:true});
  };
  locate.onclick=reset;
  function update(feed,point) {
    body=point?feed:null;
    locate.hidden=!body;
    pin.hidden=!point||point.depth<=0||point.x<.025||point.x>.975||point.y<.09||point.y>.89;
    if(!body)return;
    const site=t('site.'+body);
    const label=t('site.locate',{site});
    if(locate.textContent!==label) locate.textContent=label;
    pin.style.left=point.x*100+'%';
    pin.style.top=point.y*100+'%';
    pin.classList.toggle('flipped',point.x>.5);
    pin.setAttribute('aria-label',t('site.visit',{site}));
    const name=site+(stamps.has(body)?' ✓':'');
    if(pin.lastElementChild.textContent!==name)pin.lastElementChild.textContent=name;
  }
  function postcard(frame,feed) {
    const location={pad:'site.earth',ground:'site.earth',earth:'forecast.earth',moon:'forecast.moon',lunar:'site.moon',overhead:'site.moon'}[feed]
      ??(frame.lunar?'site.moon':frame.heat?'scene.reentryLabel':frame.space?'scene.orbitLabel':'site.earth');
    const caption=frame.time?t('caption.'+frame.phase):t('scene.standby');
    return canvas=>{
      const copy=document.createElement('canvas');
      const {width:w,height:h}=canvas;
      copy.width=w;copy.height=h;
      copy.getContext('2d').drawImage(canvas,0,0);
      canvas.height=h+Math.round(w*.168);
      const ctx=canvas.getContext('2d');
      ctx.drawImage(copy,0,0);
      ctx.translate(0,h);
      ctx.scale(w/1000,w/1000);
      ctx.fillStyle='#f2e6cd';
      ctx.fillRect(0,0,1000,169);
      ctx.fillStyle='#213837';
      ctx.font='bold 32px Georgia,Songti SC,serif';
      ctx.fillText(t(location),40,57,496);
      ctx.font='21px Georgia,Songti SC,serif';
      ctx.fillText(caption,40,93,547);
      ctx.font='15px monospace';
      ctx.fillText('PX–01   /   '+formatMissionTime(frame.time),40,132);
      ctx.fillStyle='#b74f2f';
      ctx.font='italic bold 28px Georgia';
      ctx.fillText('PagodaX',800,61);
      ctx.strokeStyle='#b74f2f';
      ctx.lineWidth=2;
      [...stamps].forEach((id,i)=>{
        ctx.save();
        ctx.translate(650+i*94,91);
        ctx.rotate(i?.11:-.12);
        for(const r of [36,41]){
          ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
        }
        ctx.textAlign='center';
        ctx.font='bold 16px Georgia,Songti SC,serif';
        ctx.fillText(t('site.'+id),0,5,65);
        ctx.restore();
      });
      for(let y=89;y<=131;y+=14){ctx.beginPath();ctx.moveTo(805,y);ctx.lineTo(949,y);ctx.stroke();}
    };
  }
  return {update,postcard};
}
