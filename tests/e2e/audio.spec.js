import { test, expect } from '@playwright/test';

async function ready(page) {
  // Observe the real browser AudioContext; no mocked sound or production inspection API.
  await page.addInitScript(() => {
    const NativeAudio = window.AudioContext;
    window.__audioContexts = [];
    window.AudioContext = class extends NativeAudio {
      constructor(...args) { super(...args); window.__audioContexts.push(this); }
      createGain() { const gain = super.createGain(); this.masterGain ??= gain; return gain; }
    };
  });
  await page.goto('/?inspect=1');
  await expect(page.locator('#stage')).toHaveAttribute('data-ready','true');
}

test('默认声音开启，实际发射手势启动音频且静音会停止输出', async ({page}) => {
  await ready(page);
  await expect(page.locator('#music')).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(()=>window.__audioContexts.length)).toBe(0);
  await page.getByRole('button',{name:'Launch',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>window.__audioContexts[0]?.state)).toBe('running');
  await page.evaluate(()=>window.__PAGODAX__.seek(10));
  await expect.poll(()=>page.evaluate(()=>window.__audioContexts[0].masterGain.gain.value)).toBeGreaterThan(.1);
  await page.locator('#music').click();
  await expect(page.locator('#music')).toHaveAttribute('aria-pressed','false');
  await expect.poll(()=>page.evaluate(()=>window.__audioContexts[0].masterGain.gain.value)).toBeLessThan(.001);
  await page.locator('#language').click();
  await expect(page.locator('#music')).toHaveAttribute('aria-pressed','false');
});

test('发射前主动静音，发射与重播不会重新打开声音', async ({page}) => {
  await ready(page);
  await page.locator('#music').click();
  await page.getByRole('button',{name:'Launch',exact:true}).click();
  expect(await page.evaluate(()=>window.__audioContexts.length)).toBe(0);
  await page.evaluate(()=>{window.__PAGODAX__.pause();window.__PAGODAX__.seek(126);});
  await page.getByRole('button',{name:'Replay',exact:true}).click();
  await expect(page.locator('#music')).toHaveAttribute('aria-pressed','false');
  expect(await page.evaluate(()=>window.__audioContexts.length)).toBe(0);
});

test('实际立体声配乐按进度启动，熄火滑行时仍有输出，暂停、静音和重开同步',async({page})=>{
  await ready(page);
  await page.evaluate(()=>{
    const proto=window.AudioBufferSourceNode.prototype;
    const start=proto.start;
    window.__musicStarts=[];
    proto.start=function(...args){
      if(this.buffer?.numberOfChannels===2) {
        const samples=this.buffer.getChannelData(0);
        const at=Math.floor(args[1]*this.buffer.sampleRate);
        const peak=samples.slice(at,at+2400).reduce((m,v)=>Math.max(m,Math.abs(v)),0);
        window.__musicStarts.push({offset:args[1],duration:this.buffer.duration,peak});
      }
      return start.apply(this,args);
    };
  });
  await page.locator('#phase-ticks [data-time="48"]').click();
  await page.locator('#cam-menu').click();
  await page.locator('button[data-feed=satellite]').click();
  await page.locator('#hold').click();
  await expect.poll(()=>page.evaluate(()=>window.__musicStarts.length)).toBeGreaterThan(0);
  const first=await page.evaluate(()=>window.__musicStarts[0]);
  expect(first.duration).toBe(126);
  expect(first.offset).toBeGreaterThanOrEqual(48);
  expect(first.peak).toBeGreaterThan(.01);
  await page.locator('#music').click();
  await expect(page.locator('#music')).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('#sound')).toHaveCount(0);
  const count=await page.evaluate(()=>{window.__PAGODAX__.seek(65);return window.__musicStarts.length;});
  await page.locator('#music').click();
  await expect.poll(()=>page.evaluate(()=>window.__musicStarts.length)).toBeGreaterThan(count);
  expect(await page.evaluate(()=>window.__musicStarts.at(-1).offset)).toBeGreaterThanOrEqual(65);
  await page.locator('#hold').click();
  await expect.poll(()=>page.evaluate(()=>window.__audioContexts[0].masterGain.gain.value)).toBeLessThan(.001);
  await page.locator('#music').click();
  await page.reload();
  await expect(page.locator('#stage')).toHaveAttribute('data-ready','true');
  await expect(page.locator('#music')).toHaveAttribute('aria-pressed','false');
});

test('visibility changes freeze the return clock and mute the audio, including at the lunar hold',async({page})=>{
  await ready(page);
  // Drive both visibility events explicitly. Headless Chrome can keep all tabs visible.
  const visibility=hidden=>page.evaluate(value=>{
    Object.defineProperty(document,'hidden',{configurable:true,value});
    document.dispatchEvent(new Event('visibilitychange'));
    return window.__PAGODAX__.state().time;
  },hidden);
  const gain=()=>page.evaluate(()=>window.__audioContexts[0]?.masterGain.gain.value);
  const time=()=>page.evaluate(()=>window.__PAGODAX__.state().time);
  await page.locator('#progress').press('End');
  await visibility(true);
  await visibility(false);
  expect(await time()).toBe(78);
  expect(await page.evaluate(()=>window.__PAGODAX__.state().playing)).toBe(false);
  await page.locator('#play').click();
  await expect.poll(gain).toBeGreaterThan(.1);
  const frozen=await visibility(true);
  await expect.poll(gain).toBeLessThan(.001);
  expect(await time()).toBe(frozen);
  const first=await page.evaluate(async()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise(requestAnimationFrame);
    return window.__PAGODAX__.state().time;
  });
  expect(first).toBe(frozen);
  await expect.poll(time).toBeGreaterThan(frozen);
  await expect.poll(gain).toBeGreaterThan(.1);
});
