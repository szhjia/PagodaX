import { test,expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { sampleFlight, MOON_HOLD, formatTelemetry } from '../../src/flight.js';
import { writeFile } from 'node:fs/promises';

test('自然播放去程78秒与返航48秒，每个可见帧的实际塔体位置与遥测同源，最后三秒品牌渐显',async({page})=>{
  test.setTimeout(160000);
  await page.goto('/?inspect=1');
  await expect(page.locator('#stage')).toHaveAttribute('data-ready','true');
  await page.getByRole('button',{name:'Launch',exact:true}).click();
  const samples=await page.evaluate(duration=>new Promise(resolve=>{
    const samples=[];
    const begin=performance.now();
    function read() {
      const state=window.__PAGODAX__.state();
      samples.push({time:state.time,renderTime:state.renderTime,lift:state.vehicleLift,altitude:document.querySelector('#altitude').textContent,velocity:document.querySelector('#velocity').textContent,stageTime:Number(document.querySelector('#stage').dataset.time),brandOpacity:Number(document.querySelector('#end-card').style.opacity),wallSeconds:(performance.now()-begin)/1000});
      if(!state.playing && state.time===duration) resolve(samples);else requestAnimationFrame(read);
    }
    requestAnimationFrame(read);
  }), MOON_HOLD);
  expect(samples.length).toBeGreaterThan(100);
  // These measurements are already in Node. Avoid creating a Playwright trace
  // step per field per frame while retaining the same half-unit tolerances.
  for(const row of samples) {
    const frame=sampleFlight(row.time);
    const telemetry=formatTelemetry(frame);
    const at=' at '+row.time+'s';
    assert.equal(row.renderTime,row.time,'Render time'+at);
    assert.ok(Math.abs(row.lift-frame.lift)<.5e-6,'Pagoda position'+at);
    assert.equal(row.altitude,telemetry.altitude,'Altitude'+at);
    assert.equal(row.velocity,telemetry.speed,'Speed'+at);
    assert.ok(Math.abs(row.stageTime-row.time)<.5e-2,'Stage time'+at);
    assert.ok(Math.abs(row.brandOpacity-frame.ending)<.5e-6,'End card opacity'+at);
    if(row.time<12) {
      assert.equal(row.altitude,'000','Preflight altitude'+at);
      assert.equal(row.velocity,'0.0','Preflight speed'+at);
    }
  }
  for(const time of [6,12,18,24,30,42,45,48,55,62,72,75,78]) expect(samples.some(row=>Math.abs(row.time-time)<.5)).toBe(true);
  expect(samples.at(-1).wallSeconds).toBeGreaterThan(77);
  expect(samples.at(-1).wallSeconds).toBeLessThan(83);
  await expect(page.locator('#play')).toHaveText('RETURN');
  await page.locator('#play').click();
  await page.waitForFunction(()=>window.__PAGODAX__.state().time===126,null,{timeout:54000});
  await expect(page.locator('#stage')).toHaveAttribute('data-phase','HOME');
  await expect(page.locator('#play')).toHaveText('REPLAY');
  await expect(page.locator('#velocity')).toHaveText('0.0');
  await expect(page.locator('#end-card')).toHaveCSS('opacity','1');
  await writeFile('test-results/flight-sync-samples.json',JSON.stringify({frames:samples.length,samples},null,2));
  await page.screenshot({path:'test-results/brand-dimmed-final.png',fullPage:true});
});
