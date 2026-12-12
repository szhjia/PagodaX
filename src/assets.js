import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { assetUrl } from './asset-url.js';

function loadImage(name) {
  return new Promise((resolve,reject)=>{
    const image=new Image();
    const timer=setTimeout(()=>{ image.src=''; reject(new Error('纹理加载超时')); },15000);
    image.onload=()=>{ clearTimeout(timer); resolve(image); };
    image.onerror=()=>{ clearTimeout(timer); reject(new Error('无法加载 '+name)); };
    image.src=assetUrl(name+'.webp');
  });
}

async function loadPad() {
  const response=await fetch(assetUrl('launchpad.glb'),{signal:AbortSignal.timeout(15000)});
  if(!response.ok) throw new Error('无法加载发射场模型');
  return new GLTFLoader().parseAsync(await response.arrayBuffer(),'');
}

const names=['changan','courts','river','paper','earth','night','moon'];
export const LOAD_STEPS = names.length + 2;

export async function loadAssets(onProgress=()=>{}) {
  let completed=0;
  const tasks=names.map(loadImage);
  tasks.push(loadPad());
  const images=await Promise.all(tasks.map(task=>task.finally(()=>onProgress(++completed))));
  const pad=images.pop().scene;
  return {pad,...Object.fromEntries(names.map((name,i)=>{
    const map=new THREE.Texture(images[i]);
    if(name==='paper') map.wrapS=map.wrapT=THREE.RepeatWrapping;
    else map.colorSpace=THREE.SRGBColorSpace;
    if(['earth','night','moon'].includes(name)) map.wrapS=THREE.RepeatWrapping;
    map.needsUpdate=true;
    return [name,map];
  }))};
}
