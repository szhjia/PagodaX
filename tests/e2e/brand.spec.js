import {test,expect} from '@playwright/test';

test('加载、页眉与两段片尾使用相同的橙色 X，无额外斜线',async({page},info)=>{
  await page.goto('/?inspect');
  const marks=page.locator('.preloader-brand,.wordmark,.end-wordmark');
  await expect(marks).toHaveText(['PagodaX','PagodaX','PagodaX']);
  await expect.soft(marks.locator('i')).toHaveCount(0,{timeout:500});
  for(const x of await marks.locator('span').all()){
    await expect(x).toHaveCSS('color','rgb(255, 121, 80)');
    await expect(x).toHaveText('X');
  }
  await expect(page.locator('#stage')).toHaveAttribute('data-ready','true');
  await page.screenshot({path:info.outputPath('preview.png'),fullPage:true});
  await page.locator('#language').click();
  await page.mouse.move(0,0);
  await page.screenshot({path:info.outputPath('preview.zh-CN.png'),fullPage:true});
  for(const t of [78,126]){
    await page.evaluate(time=>window.__PAGODAX__.seek(time),t);
    await expect(page.locator('#end-card')).toHaveCSS('opacity','1');
    await expect(page.locator('.end-wordmark')).toBeVisible();
  }
});

test('雾景上的信号标签清晰，发射与暂停键不带外框，入轨字幕使用大雁塔',async({page},info)=>{
  await page.goto('/?inspect');
  await expect(page.locator('#stage')).toHaveAttribute('data-ready','true');
  await page.locator('#language').click();
  for(const [width,height] of [[1280,1170],[390,844],[320,700]]){
    await page.setViewportSize({width,height});
    for(const t of [2,10]){
      await page.evaluate(time=>window.__PAGODAX__.seek(time),t);
      const label=page.locator('#target-marker>span');
      const text=await label.evaluate(el=>({size:parseFloat(getComputedStyle(el.lastElementChild).fontSize),bg:getComputedStyle(el).backgroundColor}));
      expect(text.size).toBeGreaterThanOrEqual(width>600?13:11);
      expect(text.bg).not.toBe('rgba(0, 0, 0, 0)');
      const tag=await label.boundingBox(),stage=await page.locator('#stage').boundingBox();
      expect(tag.x+tag.width).toBeLessThan(stage.x+stage.width);
      expect(tag.y).toBeGreaterThan(stage.y+35);
    }
  }
  await page.setViewportSize({width:1280,height:1170});
  await page.evaluate(()=>window.__PAGODAX__.seek(1));
  await page.screenshot({path:info.outputPath('lock.png'),fullPage:true});
  for (const id of ['#play','#hold','.launch-face']) await expect(page.locator(id)).toHaveCSS('border-top-width','0px');
  await page.evaluate(()=>window.__PAGODAX__.seek(48));
  await expect(page.locator('#scene-caption')).toHaveText('大雁塔与地球同框。');
});
