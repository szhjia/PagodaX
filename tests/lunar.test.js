import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { sampleFlight, formatTelemetry, DURATION, DESCENT_TIME, TOUCHDOWN_TIME } from '../src/flight.js';
import { FEEDS, directorFeed, cameraView } from '../src/camera-control.js';
import { moonRoute, sampleForecast } from '../src/forecast.js';
import { FOOT_HEIGHT, landingGear } from '../src/moonscape.js';
import { positionShot } from '../src/shots.js';

test('导播由地面到跟拍、卫星和月面，当前可用的机位不回拨时钟',()=>{
  for (const [t,feed] of [[0,'ground'],[21,'ground'],[24,'chase'],[48,'satellite'],[61.99,'satellite'],[62,'lunar'],[78,'lunar']]) {
    const f=sampleFlight(t);
    assert.equal(directorFeed(f),feed);
    assert.ok(cameraView(feed,f));
    assert.ok(cameraView('chase',f));
  }
  const views=time=>FEEDS.map(id=>cameraView(id,sampleFlight(time))).filter(Boolean);
  assert.deepEqual(views(0),['director','ground','closeup']);
  assert.deepEqual(views(12),['director','ground','chase']);
  assert.deepEqual(views(48),['director','chase','satellite']);
  assert.deepEqual(views(67),['director','chase','overhead','lunar']);
  assert.deepEqual(views(72),['director','closeup','overhead','lunar']);
});

test('入轨熄火、奔月脉冲与反推着陆，地月航线可回拨，滑行阶段保持燃料',()=>{
  const orbit=sampleFlight(48), coast=sampleFlight(54), burn=sampleFlight(56);
  assert.equal(orbit.flame,0);
  assert.equal(orbit.altitude,320000);
  assert.deepEqual(formatTelemetry(orbit),{altitude:'320', speed:'7.72', distanceUnit:'unit.km', speedUnit:'unit.kms'});
  assert.equal(orbit.propellantUsed,coast.propellantUsed);
  assert.ok(burn.flame>.8 && burn.propellantUsed>coast.propellantUsed);
  assert.ok(sampleFlight(59).moonRelative && !sampleFlight(58).moonRelative);
  assert.equal(sampleFlight(59).flame,0);
  assert.equal(sampleForecast(48).remaining,24);
  assert.equal(sampleForecast(78).remaining,0);
  assert.equal(moonRoute(orbit).x,16);
  assert.equal(moonRoute(sampleFlight(TOUCHDOWN_TIME)).x,102);
  assert.deepEqual(sampleFlight(56),burn);
});

test('最后110米减速下降，四个支脚同时接地，扬尘消散后留在月面',()=>{
  const gear=landingGear();
  for (let i=0;i<=100;i++) {
    const f=sampleFlight(DESCENT_TIME+i/10);
    const after=sampleFlight(f.time+.0001);
    assert.ok(Math.abs((f.altitude-after.altitude)*10000-f.speed)<.001);
    assert.ok(f.altitude>=0 && f.speed>=0);
    if(!f.landed) assert.ok(f.flame>0);
    if(i>=40) assert.equal(f.gear,1);
  }
  gear.update(1);
  const soles=gear.group.children.filter(child=>child.geometry.parameters.radiusBottom===17);
  assert.equal(soles.length,4);
  for (const foot of soles) assert.equal(foot.position.y-2.5,-FOOT_HEIGHT);
  assert.ok(sampleFlight(72).dust>.9);
  for (let t=TOUCHDOWN_TIME; t<=DURATION; t++) {
    const f=sampleFlight(t);
    assert.equal(f.landed,true);
    assert.equal(f.lift+f.altitude+f.flame+f.speed,0);
    assert.ok(f.propellantRemaining>0);
  }
  assert.equal(sampleFlight(DURATION).dust,0);
  gear.update(0);
  assert.equal(gear.group.visible,false);
  assert.ok(new THREE.Box3().setFromObject(gear.group).min.y>-FOOT_HEIGHT);
});

test('地月航线随转移进度推进，进入最后一千米时不会提前显示零千米',()=>{
  const positions=[48,55,58.5,62,72].map(time=>moonRoute(sampleFlight(time)).x);
  assert.ok(positions[1]<23 && positions[2]>56 && positions[2]<61 && positions[3]>95);
  assert.ok(positions.every((x,i)=>i===0 || x>positions[i-1]));
  const approach=sampleFlight(DESCENT_TIME-.002);
  assert.ok(approach.moonRelative);
  assert.equal(formatTelemetry(approach).distanceUnit,'unit.m');
  assert.equal(Number(formatTelemetry(approach).altitude),Math.round(approach.altitude));
  assert.equal(formatTelemetry(sampleFlight(DESCENT_TIME)).altitude,'110');
});

test('从奔月到月面，桌面和窄屏的导播、卫星与跟拍都连续跟住塔身',()=>{
  const lens=new THREE.PerspectiveCamera(37,1,4,24000);
  const pivot=new THREE.Group();
  const pose={x:0,y:0,zoom:1};
  for (const aspect of [1.95,2040/1536]) for (const mode of ['director','satellite','chase']) {
    let previous;
    for (let tick=-100;tick<=125;tick++) {
      const frame=sampleFlight(DESCENT_TIME+tick/25);
      const feed=mode==='director'?directorFeed(frame):mode;
      pivot.position.y=frame.lift;
      positionShot(lens,pivot,frame,feed,aspect,pose,{width:aspect,height:1},mode==='satellite');
      pivot.updateMatrixWorld();
      const center=new THREE.Vector3(0,42,0).applyMatrix4(pivot.matrixWorld).project(lens);
      assert.ok(Math.abs(center.x)<1 && Math.abs(center.y)<1);
      // NDC spans two units. A 40 ms step must move less than 1% of either axis.
      if(previous) {
        assert.ok(Math.abs(center.x-previous.x)<.02 && Math.abs(center.y-previous.y)<.02,
          mode+' at '+frame.time+'s, aspect '+aspect);
      }
      previous=center;
    }
  }
});
