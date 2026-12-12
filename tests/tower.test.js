import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createTower} from '../src/tower.js';
import {TOWER} from '../src/calibration.js';
import {TIERS} from '../src/masonry.js';
import {TRACKING_END,sampleFlight} from '../src/flight.js';

test('水墨塔从待机到升空始终为实体，七层逐级收分，塔刹高度与相机一致',()=>{
  const tower=createTower({paper:new THREE.Texture()});
  const body=tower.group.getObjectByName('seven-complete-storeys');
  const walls=body.children.filter(child=>child.name.startsWith('storey-'));
  assert.equal(walls.length,7);
  let y=0,width=Infinity;
  for(const [level,mesh] of walls.entries()) {
    mesh.geometry.computeBoundingBox();
    const box=mesh.geometry.boundingBox;
    assert.equal(mesh.position.y,y);
    assert.equal(box.min.y,0);
    assert.equal(box.max.y,TIERS[level][1]);
    assert.ok(box.max.x<width);
    width=box.max.x;
    y+=box.max.y;
    assert.ok(mesh.geometry.index.count>3000);
    assert.ok(mesh.material.depthWrite);
  }
  assert.equal(body.getObjectByName('hipped-roof').position.y,y);
  const finial=body.getObjectByName('finial');
  finial.geometry.computeBoundingBox();
  assert.equal(finial.position.y+finial.geometry.boundingBox.max.y,TOWER.height);
  assert.equal(body.children.filter(m=>m.name==='finial-stay').length,4);
  for(const t of [0,6,9,12,16,TRACKING_END]) {
    const frame=sampleFlight(t);
    tower.update(frame);
    assert.ok(tower.group.visible);
    assert.equal(tower.group.getObjectByName('nine-engine-propulsion-module').visible,frame.lift>5);
    assert.equal(walls[0].material.uniforms.heat.value,frame.flame);
  }
  assert.ok(tower.group.position.y>5000);
});

test('各层四面拱门均有真实内凹深度，斜视可见券壁',()=>{
  const tower=createTower({paper:new THREE.Texture()});
  const ray=new THREE.Raycaster();
  for(const [i,[width,rise,eave]] of TIERS.entries()) {
    const mesh=tower.group.getObjectByName('storey-'+(i+1));
    for(let face=0;face<4;face++) {
      const angle=face*Math.PI/2;
      const rotate=v=>v.applyAxisAngle(new THREE.Vector3(0,1,0),angle);
      for(const slope of [-1,0,1]) {
        ray.set(rotate(new THREE.Vector3(-slope*40,(rise-eave)*.51,width/2+40)),rotate(new THREE.Vector3(slope,0,-1).normalize()));
        const [hit]=ray.intersectObject(mesh);
        assert.ok(hit);
        const inset=width/2-Math.max(Math.abs(hit.point.x),Math.abs(hit.point.z));
        assert.ok(inset>1 && inset<7, 'tier '+i+' recess '+inset);
      }
    }
  }
});
