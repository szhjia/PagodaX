import {test,expect} from '@playwright/test';

test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
test('手机首屏直接横向取景，转动实体屏幕后不重复旋转，触控、时间轴与相机状态保持',async({page},info)=>{
  await page.addInitScript(()=>{
    window.locks=[];
    Object.defineProperty(screen.orientation,'lock',{value:async mode=>{
      window.locks.push(mode); throw new Error('System lock refused');
    }});
  });
  await page.goto('/?inspect');
  const stage=page.locator('#stage');
  await expect(stage).toHaveAttribute('data-ready','true');
  const app=()=>page.evaluate(()=>window.__PAGODAX__.state());
  const box=await stage.boundingBox();
  expect(box.height).toBeGreaterThan(box.width);
  await page.locator('#cam-menu').tap();
  await page.locator('#angles [data-feed=pad]').tap();
  const cdp=await page.context().newCDPSession(page);
  const x=box.x+box.width*.44, y=box.y+box.height*.35;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+90}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const turned=await app();
  expect(turned.yaw).toBeLessThan(-.7);
  expect(turned.pitch).toBeCloseTo(0);
  await page.locator('[data-time="48"]').tap();
  expect((await app()).time).toBe(48);
  const range=await page.locator('#progress').boundingBox();
  await page.touchscreen.tap(range.x+range.width/2,range.y+range.height*.5);
  expect((await app()).time).toBeCloseTo(39,0);
  for(const [width,height] of [[844,390],[390,844],[375,667],[667,375],[320,568],[568,320],[740,320],[915,412]]) {
    await page.setViewportSize({width,height});
    const portrait=width<height;
    await expect.poll(async()=>{const r=await stage.boundingBox();return r.width<r.height;}).toBe(portrait);
    await expect.poll(()=>page.evaluate(()=>{
      const gl=document.querySelector('#flight-visuals canvas');
      return Math.abs(gl.width/gl.height-gl.clientWidth/gl.clientHeight);
    })).toBeLessThan(.02);
    expect((await app()).yaw).toBeCloseTo(turned.yaw);
    for (const lang of ['zh-CN','en']){
      if(await page.locator('html').getAttribute('lang')!==lang)await page.locator('#language').tap();
      await page.locator('.instrument-track').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
      const clipped=await page.evaluate(()=>[...document.querySelectorAll('#stage,.controls-row button,#phase-ticks button,#zoom,.telemetry strong,.metric small')].filter(el=>{
        const r=el.getBoundingClientRect();
        return !el.closest('[hidden],[inert]')&&r.width>0&&(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5);
      }).map(el=>el.id||el.textContent));
      expect(clipped,width+' '+height+' '+lang).toEqual([]);
      if(lang==='zh-CN'&&[844,390,568,667].includes(width))await page.screenshot({path:info.outputPath('phone-'+width+'.png')});
    }
  }
  expect(await page.evaluate(()=>window.locks)).toContain('landscape');
  await page.locator('#camera-bank [data-feed=director]').tap();
  await page.locator('#progress').press('End');
  await page.locator('#play').tap();
  await expect.poll(async()=>(await app()).time).toBeGreaterThan(78);
  await page.locator('#hold').tap();
  await page.locator('[data-time="114"]').tap();
  await expect(stage).toHaveAttribute('data-phase','APPROACH');
});
