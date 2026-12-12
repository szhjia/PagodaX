import {test,expect} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';

const seek=(page,time)=>page.evaluate(t=>window.__PAGODAX__.seek(t),time);
const state=page=>page.evaluate(()=>window.__PAGODAX__.state());
const feed=(page,id)=>page.locator('#camera-bank [data-feed='+id+']').click();
async function ready(page){
  await page.goto('/?inspect');
  await expect(page.locator('#stage')).toHaveAttribute('data-ready','true');
}
async function drag(page,fraction){
  const r=await page.locator('#stage').boundingBox();
  const x=r.x+r.width*.23,y=r.y+r.height*.63;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+r.width*fraction,y,{steps:4});
  await page.mouse.up();
}

test('orbit all eight sides at dawn, ignition, in orbit and at dusk without moving the clock',async({page},info)=>{
  const errors=[];
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  page.on('pageerror',e=>errors.push(e.message));
  await ready(page);
  await feed(page,'pad');
  for(const t of [0,10,53,126]){
    await seek(page,t);
    const views=[];
    for(let i=0;i<8;i++) {
      const data=await page.evaluate(time=>{
        window.__PAGODAX__.seek(time);
        const c=document.createElement('canvas');
        c.width=520;c.height=267;
        c.getContext('2d').drawImage(document.querySelector('#flight-visuals canvas'),0,0,520,267);
        return c.toDataURL('image/jpeg',.93);
      },t);
      views.push(data);
      const current=await state(page);
      expect(current.vehicleVisible).toBe(t!==53);
      expect(current.time).toBe(t);
      expect(current.playing).toBe(false);
      await drag(page,.125);
    }
    expect(new Set(views).size).toBe(8);
    const sheet=await page.evaluate(async images=>{
      const c=document.createElement('canvas');
      c.width=4*520;c.height=534;
      for(const [i,image] of images.entries()){
        const tile=new Image();tile.src=image;await tile.decode();
        c.getContext('2d').drawImage(tile,i%4*520,Math.floor(i/4)*267);
      }
      return c.toDataURL('image/jpeg',.96).split(',')[1];
    },views);
    await writeFile(info.outputPath('pad-'+t+'.jpg'),Buffer.from(sheet,'base64'));
    await page.locator('#stage').dblclick();
    expect((await state(page)).yaw).toBe(0);
  }
  // Inspect the four stair landings at the oblique angle where paving used to flicker.
  await seek(page,0);
  const r=await page.locator('#stage').boundingBox();
  await page.mouse.move(r.x+.46*r.width,r.y+.42*r.height);
  await page.mouse.down();
  await page.mouse.move(r.x+.526*r.width,r.y+.532*r.height,{steps:5});
  await page.mouse.up();
  for(let i=0;i<4;i++){
    await page.locator('#stage').screenshot({path:info.outputPath('stairs-'+i+'.png')});
    await drag(page,.25);
  }
  expect(errors).toEqual([]);
});

test('landmarks are occluded, locatable and open an independent live feed with a saved stamp',async({page},info)=>{
  await ready(page);
  await feed(page,'pad');
  await drag(page,.17);
  const angle=(await state(page)).yaw;
  await page.locator('#stage').hover();
  await page.mouse.wheel(0,-240);
  await expect.poll(async()=>(await state(page)).cameraZoom).toBeGreaterThan(1);
  const zoom=(await state(page)).cameraZoom;
  for(const id of ['moon','earth']){
    await feed(page,id);
    await expect(page.locator('#site-pin')).toBeVisible();
    await drag(page,.5);
    await expect(page.locator('#site-pin')).toBeHidden();
    await page.locator('#locate').click();
    await expect(page.locator('#site-pin')).toBeVisible();
    await page.locator('#site-pin').click();
    const s=await state(page);
    expect(s.feed).toBe(id==='earth'?'pad':'lunar');
    expect(s.vehicleVisible).toBe(id==='earth');
    expect(s.time).toBe(0);
  }
  const restored=await state(page);
  expect(restored.yaw).toBeCloseTo(angle);
  expect(restored.cameraZoom).toBeCloseTo(zoom);
  await seek(page,58);
  expect((await state(page)).vehicleVisible).toBe(false);
  await page.locator('#language').click();
  await page.locator('[data-time="72"]').click();
  expect((await state(page)).yaw).toBeCloseTo(angle);
  await page.reload();
  await expect(page.locator('#stage')).toHaveAttribute('data-ready','true');
  for(const id of ['earth','moon']){
    await feed(page,id);
    await expect(page.locator('#site-pin')).toContainText('✓');
  }
  const download=async id=>{
    const file=page.waitForEvent('download');
    await page.locator('#'+id).click();
    const result=await file;
    return readFile(await result.path());
  };
  const photo=await download('photo');
  const card=await download('postcard');
  expect(card.readUInt32BE(16)).toBe(photo.readUInt32BE(16));
  expect(card.readUInt32BE(20)).toBeGreaterThan(photo.readUInt32BE(20));
  const after=await download('photo');
  await writeFile(info.outputPath('photo.png'),photo);
  await writeFile(info.outputPath('postcard.png'),card);
  await writeFile(info.outputPath('after.png'),after);
  expect(photo.equals(after)).toBe(true);
});

test('only Return leaves the hold, route reversal and scrubbing retain the selected feed',async({page})=>{
  await ready(page);
  await feed(page,'earth');
  await page.locator('#progress').press('End');
  await page.locator('#stage').press('Space');
  expect((await state(page)).playing).toBe(false);
  await expect(page.locator('#play')).toHaveText('RETURN');
  await page.locator('#play').click();
  await expect.poll(async()=>(await state(page)).time).toBeGreaterThan(78);
  await page.locator('#hold').click();
  await page.locator('[data-time="102"]').click();
  await expect(page.locator('#orbit-altitudes')).toHaveText('Earth');
  await expect(page.locator('#insertion-countdown')).toHaveText('00:18');
  expect((await state(page)).feed).toBe('earth');
  await page.locator('#leg').click();
  await expect(page.locator('#progress')).toHaveAttribute('max','78');
  await page.locator('#progress').press('End');
  expect((await state(page)).playing).toBe(false);
  await page.locator('#leg').click();
  await page.locator('#progress').press('End');
  await expect(page.locator('#play')).toHaveText('REPLAY');
  expect((await state(page)).feed).toBe('earth');
  await page.locator('#play').click();
  expect((await state(page)).selection).toBe('director');
  await expect(page.locator('#leg')).toBeHidden();
});

test('legacy mute wins, the single note restores sound and offline model failure has a retry',async({page})=>{
  await page.addInitScript(()=>{if(!sessionStorage.tested){localStorage.setItem('pagodax.sound','off');sessionStorage.tested='1';}});
  await ready(page);
  await expect(page.locator('#music')).toHaveAttribute('aria-pressed','false');
  await page.locator('#music').click();
  await page.reload();
  await expect(page.locator('#music')).toHaveAttribute('aria-pressed','true');
  await page.route('**/launchpad.glb',r=>r.abort());
  await page.reload();
  await expect(page.locator('#stage')).toHaveAttribute('data-ready','fallback');
  await expect(page.locator('#cam-menu')).toBeDisabled();
  await expect(page.locator('#stage-message button')).toBeVisible();
});

test.describe('touch and restricted storage',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('one finger can orbit at 1×, a cancelled drag releases, and a stamp still works',async({page},info)=>{
    await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new Error('Storage blocked');}}));
    await ready(page);
    await feed(page,'pad');
    const stage=page.locator('#stage');
    await expect(stage).toHaveCSS('touch-action','none');
    const box=await stage.boundingBox();
    const x=box.x+box.width*.35,y=box.y+box.height*.47;
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-21,y:y+75}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    await expect(stage).toHaveAttribute('data-dragging','false');
    const before=await state(page);
    expect(before.cameraZoom).toBe(1);
    expect(Math.abs(before.yaw)).toBeGreaterThan(.5);
    expect(before.pitch).toBeGreaterThan(0);
    await page.screenshot({path:info.outputPath('pad-mobile.png'),fullPage:true});
    await feed(page,'moon');
    await page.locator('#site-pin').tap();
    expect((await state(page)).vehicleVisible).toBe(false);
    await feed(page,'moon');
    await expect(page.locator('#site-pin')).toContainText('✓');
    await feed(page,'pad');
    expect((await state(page)).yaw).toBeCloseTo(before.yaw);
    await stage.press('ArrowRight');
    expect((await state(page)).yaw).toBeGreaterThan(before.yaw);
    await page.locator('#zoom-auto').tap();
    expect((await state(page)).yaw).toBe(0);
    await feed(page,'director');
    await expect(stage).toHaveCSS('touch-action','pan-y');
  });
});

test('CAM opens the same orbit as the pad button, including after the final director shot',async({page},info)=>{
  await ready(page);
  await page.locator('#cam-menu').click();
  const pad=page.locator('#angles [data-feed=pad]');
  await expect(pad).toBeVisible({timeout:2000});
  await pad.click();
  await drag(page,.13);
  const angle=(await state(page)).yaw;
  expect(Math.abs(angle)).toBeGreaterThan(.5);
  await feed(page,'moon');
  await feed(page,'pad');
  expect((await state(page)).yaw).toBeCloseTo(angle);
  await feed(page,'director');
  await seek(page,114);
  await page.locator('#stage').screenshot({path:info.outputPath('arrival.png')});
  await seek(page,126);
  await drag(page,-.05);
  const s=await state(page);
  expect(s.selection).toBe('pad');
  expect(s.yaw).toBeGreaterThan(angle);
  expect(s.time).toBe(126);
});

test('the first return tick and slider start stay on the homeward leg',async({page})=>{
  await ready(page);
  await page.locator('#progress').press('End');
  await page.locator('#play').click();
  await page.locator('[data-time="90"]').click();
  await page.locator('[data-time="78"]').click();
  expect((await state(page)).playing).toBe(true);
  await page.locator('#hold').click();
  await page.locator('#progress').press('Home');
  await expect(page.locator('#stage')).toHaveAttribute('data-phase','REIGNITION');
  await expect(page.locator('#orbit-altitudes')).toHaveText('Earth');
  await expect(page.locator('#insertion-countdown')).toHaveText('00:42');
  await page.locator('#language').click();
  await feed(page,'moon');
  await expect(page.locator('#stage')).toHaveAttribute('data-phase','REIGNITION');
  await page.locator('#leg').click();
  await page.locator('#progress').press('End');
  await expect(page.locator('#stage')).toHaveAttribute('data-phase','LANDED');
  expect((await state(page)).playing).toBe(false);
});
