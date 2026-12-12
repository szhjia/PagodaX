import { test,expect } from '@playwright/test';

test('四台相机从待机到结尾只加载本地画卷、地月纹理与模型资源，无摄影入口和天气档案', async ({page})=>{
  const images=new Set();
  page.on('request',req=>{if(req.resourceType()==='image') images.add(new URL(req.url()).pathname);});
  await page.goto('/?inspect=1');
  await expect(page.locator('#stage')).toHaveAttribute('data-ready','true');
  await expect(page.locator('#art,#open-atmosphere,#atmosphere-dialog,#comparison')).toHaveCount(0);
  for(const time of [0,6,12,16,21,24,42,48,62,78]) {
    await page.evaluate(t=>window.__PAGODAX__.seek(t),time);
    if(time===21) await expect(page.locator('#tracking-panel')).toBeVisible();
  }
  expect([...images].filter(src=>src.includes('/assets/')).sort()).toEqual(
    ['changan','courts','earth','moon','night','pagoda-vehicle-mark','paper','river','scroll'].map(name=>'/assets/'+name+'.webp')
  );
});

test('塔身材质按世界法线着墨，几何细节在变焦时保持对比度', async ({page})=>{
  await page.goto('/?inspect=1');
  await expect(page.locator('#stage')).toHaveAttribute('data-ready','true');
  const {front,oblique,contrast}=await page.evaluate(async()=>{
    const THREE=await import('/node_modules/three/build/three.module.js');
    const {createTower}=await import('/src/tower.js');
    const {sampleFlight}=await import('/src/flight.js');
    const renderer=new THREE.WebGLRenderer();
    const target=new THREE.WebGLRenderTarget(256,128);
    renderer.setRenderTarget(target);
    const paper=new THREE.DataTexture(new Uint8Array([138,138,138,255]),1,1);
    paper.needsUpdate=true;
    const tower=createTower({paper});
    tower.update(sampleFlight(0));
    const model=tower.group.getObjectByName('storey-1');
    const scene=new THREE.Scene();
    scene.add(model);
    const camera=new THREE.OrthographicCamera(-80,80,40,-40,.1,1000);
    function sample(x) {
      camera.position.set(x,30,400);
      camera.lookAt(33,30,78);
      renderer.render(scene,camera);
      const pixel=new Uint8Array(4);
      renderer.readRenderTargetPixels(target,128,64,1,1,pixel);
      return [...pixel];
    }
    const front=sample(33);
    const pixels=new Uint8Array(256*128*4);
    renderer.readRenderTargetPixels(target,0,0,256,128,pixels);
    const tones=[];
    for(let y=35;y<80;y++) for(let x=40;x<190;x++) tones.push(pixels[(y*256+x)*4]);
    const oblique=sample(45);
    target.dispose(); paper.dispose(); renderer.dispose();
    return {front,oblique,contrast:Math.max(...tones)-Math.min(...tones)};
  });
  expect(contrast).toBeGreaterThan(50);
  for(let i=0;i<3;i++) expect(Math.abs(front[i]-oblique[i])).toBeLessThanOrEqual(3);
});
