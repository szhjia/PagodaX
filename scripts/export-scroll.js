// Capture only the WebGL pass, without clocks or controls, as a still for
// devices without WebGL and browsers recovering from a lost context.
import { chromium } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome'});
try {
  const page=await browser.newPage({viewport:{width:1920,height:1360},deviceScaleFactor:1.5});
  const url=new URL(process.argv[2] || 'http://127.0.0.1:5173/');
  url.searchParams.set('inspect','1');
  await page.goto(url.href);
  await page.locator('#stage[data-ready="true"]').waitFor();
  const data=await page.evaluate(()=>{
    window.__PAGODAX__.seek(0);
    const canvas=document.querySelector('#flight-visuals canvas');
    return canvas.toDataURL('image/webp',.94).split(',')[1];
  });
  await writeFile(new URL('../public/assets/scroll.webp',import.meta.url),Buffer.from(data,'base64'));
} finally { await browser.close(); }
