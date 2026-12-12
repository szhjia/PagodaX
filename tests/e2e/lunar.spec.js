import {test,expect} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';

test('奔月到下降连续运镜，塔身、地平线和手动取景在交接点不跳帧', async ({page}, testInfo)=>{
  await page.goto('/?inspect');
  await expect(page.locator('#stage')).toHaveAttribute('data-ready','true');
  for(const feed of ['director','satellite','chase']) {
    await page.evaluate(()=>window.__PAGODAX__.seek(59));
    await page.locator('button[data-feed='+feed+']').click();
    const result=await page.evaluate(()=>{
      const app=window.__PAGODAX__, canvas=document.querySelector('#flight-visuals canvas');
      const strip=document.createElement('canvas');
      strip.width=1280; strip.height=4*218;
      const ctx=strip.getContext('2d',{willReadFrequently:true});
      const samples=[59,60,61,61.5,61.96,62,62.04,62.5,63,63.5,64,65];
      const frames=samples.map((t,i)=>{
        app.seek(t);
        const x=i%3*426, y=Math.floor(i/3)*218;
        ctx.drawImage(canvas,x,y,426,218);
        return {target:app.state().mainTarget, data:ctx.getImageData(x,y,426,218).data};
      });
      const delta=(a,b)=>a.data.reduce((sum,v,i)=>sum+Math.abs(v-b.data[i]),0)/a.data.length;
      const jumps=[4,5].map(i=>({
        dx:Math.abs(frames[i].target.x-frames[i+1].target.x)/2,
        dy:Math.abs(frames[i].target.y-frames[i+1].target.y)/2,
        change:delta(frames[i],frames[i+1])
      }));
      const captured=strip.toDataURL('image/jpeg',.94).split(',')[1];
      app.seek(62.5);
      ctx.drawImage(canvas,0,0,426,218);
      const rewind=delta(frames[7],{data:ctx.getImageData(0,0,426,218).data});
      return {jumps,rewind,strip:captured};
    });
    await writeFile(testInfo.outputPath(feed+'.jpg'),Buffer.from(result.strip,'base64'));
    await writeFile(testInfo.outputPath(feed+'.json'),JSON.stringify({jumps:result.jumps,rewind:result.rewind}));
    for(const jump of result.jumps) {
      expect(jump.dx,feed).toBeLessThan(.01);
      expect(jump.dy,feed).toBeLessThan(.01);
      expect.soft(jump.change,feed).toBeLessThan(4);
    }
    expect(result.rewind).toBeLessThan(.1);
  }
  await page.locator('button[data-feed=director]').click();
  await page.evaluate(()=>window.__PAGODAX__.seek(61.9));
  await page.locator('#stage').dblclick();
  await page.evaluate(()=>window.__PAGODAX__.seek(62.1));
  await expect(page.locator('#zoom-value')).toHaveText('2.40×');
});

test('机位仅展示塔所在位置的视角，切换不跳时，倒拖退出覆盖区后自动导播',async({page})=>{
  await page.goto('/?inspect');
  const stage=page.locator('#stage');
  await expect(stage).toHaveAttribute('data-ready','true');
  await page.locator('#language').click();
  const angles=page.locator('#camera-bank button:visible span');
  const feed=id=>page.locator('button[data-feed='+id+']');
  const seek=t=>page.evaluate(time=>window.__PAGODAX__.seek(time),t);
  for(const [time,labels] of [[0,['导播','地面','近景']],[25,['导播','地面','跟拍']],
    [50,['导播','跟拍','卫星']],[68,['导播','跟拍','卫星俯拍','月面']],[78,['导播','近景','卫星俯拍','月面']]]) {
    await seek(time);
    await expect(angles).toHaveText(labels);
    for (const button of await page.locator('#camera-bank button:visible').all()) {
      await button.click();
      await expect(stage).toHaveAttribute('data-time',time.toFixed(3));
      expect(await page.evaluate(()=>window.__PAGODAX__.state().playing)).toBe(false);
    }
  }
  await seek(56);
  await expect(feed('lunar')).toBeHidden();
  await expect(feed('director')).toHaveAttribute('aria-pressed','true');
  await expect(stage).toHaveAttribute('data-feed','satellite');
  await feed('satellite').click();
  await seek(18);
  await expect(feed('satellite')).toBeHidden();
  await expect(stage).toHaveAttribute('data-feed','ground');
  await feed('ground').click();
  await seek(50);
  await expect(stage).toHaveAttribute('data-feed','satellite');
  await page.locator('#hold').click();
  await feed('chase').click();
  const state=await page.evaluate(()=>window.__PAGODAX__.state());
  expect(state.playing).toBe(true);
  expect(state.time).toBeGreaterThanOrEqual(50);
  expect(state.time).toBeLessThan(52);
});

test('卫星拍摄可下载干净的 PNG，切换机位时保持暂停和当前任务时间',async({page},testInfo)=>{
  await page.goto('/?inspect');
  const stage=page.locator('#stage');
  await expect(stage).toHaveAttribute('data-ready','true');
  const feed=id=>page.locator('button[data-feed='+id+']');
  await expect(feed('satellite')).toBeHidden();
  await page.locator('#phase-ticks [data-time="48"]').click();
  await feed('satellite').click();
  await expect(stage).toHaveAttribute('data-time','48.000');
  await expect(stage).toHaveAttribute('data-feed','satellite');
  await expect(page.locator('#camera-id')).toHaveText('CAM 03');
  await expect(page.locator('#insertion-countdown')).toHaveText('00:24');
  await expect(page.locator('#altitude-unit')).toHaveText('km');
  const capture=async()=>{
    const file=page.waitForEvent('download');
    await page.locator('#photo').click();
    const download=await file;
    expect(download.suggestedFilename()).toMatch(/^PagodaX-.*\.png$/);
    return readFile(await download.path());
  };
  const satellite=await capture();
  expect(satellite.subarray(1,4).toString()).toBe('PNG');
  expect(satellite.length).toBeGreaterThan(50000);
  expect(satellite.readUInt32BE(16)/satellite.readUInt32BE(20)).toBeCloseTo(1.95,2);
  await feed('chase').click();
  await expect(stage).toHaveAttribute('data-time','48.000');
  await expect(stage).toHaveAttribute('data-feed','chase');
  const other=await capture();
  expect(satellite.equals(other)).toBe(false);
  await feed('director').click();
  await expect(stage).toHaveAttribute('data-feed','satellite');
  expect(satellite.equals(await capture())).toBe(true);
  await expect(feed('lunar')).toBeHidden();
  await page.locator('#phase-ticks [data-time="62"]').click();
  await feed('lunar').click();
  await expect(stage).toHaveAttribute('data-time','62.000');
  await expect(page.locator('#altitude-label')).toHaveText('ABOVE MOON');
  const descent=await capture();
  await feed('satellite').click();
  expect((await capture()).equals(descent)).toBe(false);
  await expect(stage).toHaveAttribute('data-time','62.000');
  await feed('lunar').click();
  expect((await capture()).equals(descent)).toBe(true);
  await page.evaluate(()=>window.__PAGODAX__.seek(72));
  await expect(stage).toHaveAttribute('data-phase','LANDED');
  await expect(page.locator('#velocity')).toHaveText('0.0');
  await expect(page.locator('#engine-output')).toHaveText('000%');
  await expect(page.locator('#altitude')).toHaveText('000');
  await page.locator('#language').click();
  await expect(page.locator('#camera-mode')).toContainText('静海');
  await expect(stage).toHaveAttribute('data-time','72.000');
  await stage.screenshot({path:testInfo.outputPath('touchdown.png')});
  await expect(feed('ground')).toBeHidden();
  await page.locator('#phase-ticks [data-time="0"]').click();
  await feed('ground').click();
  await expect(stage).toHaveAttribute('data-phase','STANDBY');
});

test('缩放、移动和切换机位可反复操作，手机和桌面地月航段的按钮与遥测都在窗口内',async({page},testInfo)=>{
  await page.goto('/?inspect');
  await expect(page.locator('#stage')).toHaveAttribute('data-ready','true');
  for(const [width,height] of [[320,700],[390,844],[768,1024],[1280,720],[1440,1000]]) {
    await page.setViewportSize({width,height});
    for(const t of [0,24,48,58.5,60.5,67,78]) {
      await page.evaluate(time=>window.__PAGODAX__.seek(time),t);
      const clipped=await page.evaluate(()=>{
        const root=document.querySelector('.flight-window').getBoundingClientRect();
        return [...document.querySelectorAll('.controls-row button:not([hidden]),.metric small,.phase-ticks button')].filter(el=>{
          const r=el.getBoundingClientRect();
          return r.left<root.left || r.right>root.right || r.width<1 || r.height<1;
        }).map(el=>el.id||el.textContent);
      });
      expect(clipped,JSON.stringify({width,t})).toEqual([]);
      if([48,60.5,78].includes(t)) await page.screenshot({path:testInfo.outputPath('shot-'+width+'-'+t+'.png'),fullPage:true});
    }
  }
  await page.locator('#stage').dblclick();
  await expect(page.locator('#zoom-value')).toHaveText('2.40×');
  await expect(page.locator('#end-card')).toHaveCSS('opacity','0');
  await page.locator('#zoom-auto').click();
  await expect(page.locator('#end-card')).toHaveCSS('opacity','1');
});
