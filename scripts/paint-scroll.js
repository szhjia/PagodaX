// Rebuild the ink layers with the project's local Chrome. No photographs or
// external brushes are sampled. Coordinates are shared with the flight camera.
import { chromium } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

function paint() {
  const W=2040, H=1536;
  const canvas=document.createElement('canvas');
  canvas.width=W; canvas.height=H;
  const c=canvas.getContext('2d');
  const images={};
  function save(name) {
    images[name]=canvas.toDataURL('image/webp',.95).split(',')[1];
    c.clearRect(0,0,W,H);
  }
  let seed=1054;
  const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const jitter=()=>r()+r()+r()-1.5;
  const ink='#16292b', moss='#304747', paper='#f5ecd7';
  function line(x,y,u,v,tone,width=1) {
    c.strokeStyle=tone; c.lineWidth=width;
    c.beginPath(); c.moveTo(x,y); c.lineTo(u,v); c.stroke();
  }
  function rect(x,y,w,h,tone) {
    c.fillStyle=tone; c.fillRect(x,y,w,h);
  }
  function wash(top,bottom,a,b) {
    const g=c.createLinearGradient(0,top,0,bottom);
    g.addColorStop(0,a);g.addColorStop(1,b);
    return g;
  }
  function brush(x,y,wx,wy,tone) {
    c.fillStyle=tone; c.beginPath();
    for(let i=0;i<16;i++) {
      const a=i*Math.PI/8, k=.6+r()*.65;
      c.lineTo(x+wx*k*Math.cos(a),y+wy*k*Math.sin(a));
    }
    c.fill();
  }
  function pine(x,y,h,tone,lean=0) {
    const X=t=>x+h*(lean*t+.043*Math.sin(8*t)+.01*Math.sin(22*t));
    for(let i=0;i<15;i++) {
      const t=i/15;
      line(X(t),y-h*t,X(t+1/15),y-h*(t+1/15),tone,h*(.046-.042*t));
    }
    for(let i=0;i<22;i++) {
      const t=.31+i*.032+r()*.03;
      const w=(i%2?1:-1)*(.44-.32*t)*h*(.4+.7*r());
      const u=X(t)+w, v=y-h*(t+.04+jitter()*.07);
      line(X(t),y-h*t,u-w*.27,v+h*.024,tone,h*.009);
      line(X(t)+2,y-h*t+1,u-w*.3,v+h*.027,'#d3ceb855',h*.002);
      for(let k=0;k<7;k++) {
        const offset=jitter()*h*.028;
        line(u-w*.27,v+h*.024,u+offset,v-h*.04*r(),tone,h*.003);
      }
      line(u-w*.27,v+h*.024,u,v,tone,h*.008);
      const spread=h*(.16-.08*t);
      for(let n=0;n<60;n++) {
        const dx=jitter(), dy=jitter();
        brush(u+dx*spread,v+(dy*.29+dx*dx*.14)*spread,spread*(.06+r()*.27),spread*(.04+r()*.11),tone);
      }
    }
  }
  function grove(x,y,w,h,count,tone) {
    for(let i=0;i<count;i++) {
      const u=x+jitter()*w;
      const size=h*(.3+r()*.7);
      line(u,y,u+jitter()*size*.1,y-size,tone,size*.02);
      brush(u,y-size*.22,size*.38,size*.39,tone);
      for(let j=0;j<38;j++) {
        const dx=jitter()*.37;
        brush(u+dx*size,y-size*(.8+jitter()*.25-dx*dx),size*(.06+r()*.14),size*.13,tone);
      }
    }
  }
  // Each roof has a bowed ridge, two raised corners, tile seams and an
  // interrupted dry-brush line of light under the eave.
  function hall(x,y,w,levels,tone,lit=false) {
    c.save(); c.translate(x,y); c.scale(w/200,w/200);
    for(let level=0;level<levels;level++) {
      rect(-72,-41,144,42,paper);
      rect(-72,-41,144,15,tone);
      for(let j=-3;j<=3;j++) {
        rect(j*20-8,-31,16,30,tone);
        for(let k=-1;k<=1;k++) rect(j*20+4*k,-24,1,18,lit?'#e7a463':'#dac6a060');
        rect(j*20-11,-35,3,35,tone);
        rect(j*20-15,-31,12,4,tone);
      }
      rect(-77,-3,154,4,tone);
      const top=level===levels-1?-84:-65;
      c.beginPath();c.moveTo(-106,-56);
      c.quadraticCurveTo(-69,-53,-43,top);
      c.quadraticCurveTo(0,top+5,43,top);
      c.quadraticCurveTo(69,-53,106,-56);
      c.quadraticCurveTo(85,-32,0,-34);
      c.quadraticCurveTo(-85,-32,-106,-56);
      c.fillStyle=tone; c.fill();
      for(let i=-42;i<=42;i++) {
        const t=i/42;
        line(t*42,top+4,t*81,-40-6*t*t,'#fffae42b',.4+r()*.8);
      }
      for(const side of [-1,1]) {
        line(43*side,top,49*side,top-8,tone,3);
        line(94*side,-52,109*side,-62,tone,2);
        line(0,-36,side*68,-38,'#e1dfbd99',1.3);
      }
      line(-45,top,45,top,tone,3);
      c.translate(0,-57);c.scale(.84,.94);
    }
    c.restore();
  }
  // City behind the launch court. Leave a pale valley behind the seven tiers.
  for(let layer=0;layer<3;layer++) {
    c.globalAlpha=[.22,.42,.74][layer];
    const tone=['#647c79','#435c5a','#2c4442'][layer];
    const baseline=680+layer*64;
    for(let x=-50;x<W+100;x+=42+r()*60) {
      const y=baseline+Math.sin(x*.013+layer)*17+jitter()*23;
      if(Math.abs(x-1054)<172) continue;
      grove(x,y+15,48,42+r()*38,12,tone);
      rect(x-79,y-9,158,125,tone);
      hall(x,y,52+r()*105,r()>.84?2:1,tone);
    }
    for(const x of [420,1570]) hall(x+layer*110,baseline,140+layer*14,3,tone);
    c.globalAlpha=1;
    rect(0,baseline-76,W,246,wash(baseline-76,baseline+22,'#ebe7d500','#ebe7d5'));
  }
  for(let i=0;i<32;i++) {
    const x=i*71, y=844+jitter()*15;
    grove(x,y,58,68,9,moss);
    if(Math.abs(x-1054)>180) hall(x,y,115+r()*88,1,moss);
  }
  hall(638,840,208,2,moss,true); hall(1485,840,233,2,moss,true);
  rect(0,805,W,90,wash(805,890,'#dcdcc800','#dcdcc8'));
  save('courts');

  // Foreground bank, stone terrace and river.
  rect(0,881,W,H-881,wash(881,1320,'#dfdecc','#849e98'));
  for(let i=0;i<3900;i++) {
    const x=r()*W,y=882+r()*654;
    line(x,y,x+r()*87,y+jitter()*1.7,r()>.5?'#344c4c31':'#fffaec86',r()*1.9+.3);
  }
  for(let i=0;i<950;i++) {
    const x=1054+jitter()*113,y=890+r()*270;
    line(x,y,x+r()*46,y+.3,'#34424016',r()*3);
  }
  rect(0,845,W,40,moss);
  for(let i=0;i<94;i++) rect(i*22,837,14,12,moss);
  rect(863,785,382,93,ink);
  for(let i=0;i<19;i++) {
    rect(864,790+i*4.6,380,1,'#faf5d52a');
    for(let j=0;j<23;j++) rect(866+j*17+(i%2)*8,790+i*4.6,.8,4,'#faf5d52a');
  }
  for(let i=0;i<=18;i++) {
    const x=867+i*20.8;
    rect(x,768,4,22,ink);rect(x-2,766,8,3,ink);
    if(i<18) for(let j=0;j<3;j++) rect(x,771+j*6,21,2.4,ink);
  }
  rect(855,787,398,4,ink);
  for(let i=0;i<23;i++) rect(940+i*3,878-i*3.5,229-i*6,2,'#c5c5ae');
  for(const x of [808,1300]) hall(x,870,174,1,ink,true);
  for(const edge of [0,W]) {
    const side=edge?-1:1;
    for(let i=0;i<15;i++) {
      const x=edge+side*(70+i*46);
      grove(x,887,45,125,9,moss);
      if(i%3===0) pine(x,883,147+r()*124,moss,side*.06);
    }
    hall(edge+side*342,879,edge?330:275,edge?2:1,ink,true);
    const count=edge?13:18;
    for(let i=0;i<count;i++) {
      const x=edge+side*i*41;
      const y=1150-i*10+Math.sin(i*.7)*17;
      const size=(count-i)*7+30;
      grove(x,y-51,52,size,7,i%3?moss:ink);
      for(let j=0;j<26;j++) {
        const u=x+jitter()*46,v=y-52+r()*56;
        brush(u,v,36,25,ink);
        line(u-18,v-7,u+16,v-8,'#f7e6bc3d',1);
        line(u-18,v-7,u-32,v+6,'#f7e6bc3d',.7);
      }
      for(let j=0;j<32;j++) {
        const u=x+jitter()*63,v=y+26+r()*44;
        line(u,v,u+side*r()*55,v+jitter(),'#2c454099',r()*3);
      }
    }
    pine(edge+side*16,1068,edge?413:575,ink,side*(edge?.44:.33));
    pine(edge+side*(edge?365:478),1010,edge?178:215,ink,-side*.21);
    for(let i=0;i<(edge?3:7);i++) {
      const x=edge+side*(edge?320+i*25:505+i*26),y=edge?910:874;
      const h=43+r()*73;
      for(let j=0;j<10;j++) {
        const u=x+jitter()*43,v=y+jitter()*28;
        line(x,y+85,u,v,'#251f19',1.7);
        for(let k=0;k<55;k++) {
          const dx=jitter();
          brush(u+dx*h*.31,v+(jitter()*.15+dx*dx*.13)*h,3+r()*7,2+r()*4,
            r()>.6?'#c86835a0':'#913e25aa');
        }
      }
    }
  }
  // A single skiff with a standing boatman for scale.
  c.save(); c.translate(-68,0);
  c.beginPath();c.moveTo(1212,994);c.quadraticCurveTo(1267,1001,1321,991);
  c.lineTo(1304,1002);c.lineTo(1226,1004);c.fillStyle=ink;c.fill();
  brush(1284,984,19,10,ink);rect(1265,984,38,11,ink);
  rect(1244,973,4,24,ink);brush(1245,971,5,3,ink);
  line(1233,965,1265,1008,ink,1.8);
  for(let i=0;i<36;i++) {
    const x=1260+jitter()*46,y=1007+r()*26;
    line(x,y,x+r()*23,y,'#283c3980');
  }
  c.restore();
  for(let i=0;i<47;i++) {
    const x=i*47, y=1235+Math.sin(x*.006)*63+jitter()*54;
    rect(x-27,y,68,H-y,ink);
    grove(x,y+33,48,126,7,ink);
  }
  save('river');

  // Fibres and broad washes, repeated in the sky and on the masonry.
  const fibres=c.createImageData(512,512);
  for(let i=0;i<fibres.data.length;i+=4) {
    const v=146+jitter()*79;
    fibres.data.set([v,v,v,255],i);
  }
  c.putImageData(fibres,0,0);
  for(let i=0;i<15000;i++) {
    const x=r()*512,y=r()*512;
    line(x,y,x+jitter()*29,y+jitter()*14,r()>.5?'#ffffff40':'#0b26262b',.7);
  }
  const tile=document.createElement('canvas');
  tile.width=tile.height=512;
  tile.getContext('2d').drawImage(canvas,0,0);
  images.paper=tile.toDataURL('image/webp',.9).split(',')[1];
  return images;
}
const browser=await chromium.launch({channel:'chrome'});
try {
  const page=await browser.newPage();
  const images=await page.evaluate(paint);
  for(const [name,image] of Object.entries(images)) {
    await writeFile(new URL('../public/assets/'+name+'.webp',import.meta.url),Buffer.from(image,'base64'));
  }
} finally { await browser.close(); }
