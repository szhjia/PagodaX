import { readFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const baseline = (await readFile('docs/evidence/original-sha256.txt', 'utf8')).trim().split('\n');
for (const line of baseline) {
  const [expected, path] = line.split(/\s+/, 2);
  const actual = createHash('sha256').update(await readFile(path)).digest('hex');
  assert.equal(actual, expected, `${path} 原始照片发生变化`);
}
let firstLoad = 0;
const assets = await readdir('dist/assets');
const images = ['earth.webp', 'night.webp', 'moon.webp', 'changan.webp', 'courts.webp', 'river.webp', 'paper.webp', 'scroll.webp', 'pagoda-vehicle-mark.webp'];
assert.deepEqual(assets.filter(file => /\.(webp|jpe?g|avif|png|gif)$/i.test(file)).sort(), images.sort(),
  '发布目录的图像应只包含水墨图层、地月贴图、静帧和飞行器图标');
const set=await readFile('dist/assets/launchpad.glb');
assert.equal(set.toString('ascii',0,4),'glTF');
assert.ok(set.length < 3 * 1024 * 1024, '发射台 GLB 超过 3 MiB');
const gltf=JSON.parse(set.toString('utf8',20,20+set.readUInt32LE(12)));
assert.ok(gltf.buffers.every(b=>!b.uri) && !gltf.images?.length);
for(const file of assets) firstLoad += (await stat(`dist/assets/${file}`)).size;
firstLoad += (await stat('dist/index.html')).size;
assert.ok(firstLoad < 8 * 1024 * 1024, `首屏资源 ${firstLoad} 超过8MiB`);
const provenance = JSON.parse(await readFile('.agents/skills/provenance.json', 'utf8'));
for (const skill of provenance.skills) {
  assert.ok((await stat(`.agents/skills/${skill}/SKILL.md`)).isFile());
  assert.ok((await stat(`.agents/skills/${skill}/LICENSE`)).isFile());
}
console.log(`PASS: ${baseline.length} 张原图SHA256不变；首屏资源上界 ${(firstLoad / 1024 / 1024).toFixed(2)} MiB；${provenance.skills.length} 个工程技能完整。`);
