import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MissionClock, sampleFlight, DURATION} from '../src/flight.js';
import {moonRoute,sampleForecast} from '../src/forecast.js';
import {FEEDS, cameraView, directorFeed} from '../src/camera-control.js';
import {readFileSync,statSync} from 'node:fs';
import {Raycaster,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

test('overshoot and a second trip through the outbound leg both stop on the Moon',()=>{
  const c=new MissionClock();
  for(let i=0;i<2;i++){
    c.seek(77.99); c.play(); c.tick(10);
    assert.equal(c.time,78); assert.equal(c.playing,false);
    assert.equal(c.tick(30).time,78);
    c.play(); c.tick(5,true); assert.equal(c.time,78);
    assert.equal(c.tick(5).phase,'DEPARTURE');
    c.tick(90); assert.equal(c.time,126); assert.equal(c.playing,false);
  }
  c.play(); assert.equal(c.time,0);
});
test('homeward coast, reentry, braking and dusk are seekable and use a continuous reserve',()=>{
  assert.equal(DURATION,126);
  const phases=['LANDED','REIGNITION','DEPARTURE','HOMEWARD','REENTRY','CLOUDS','APPROACH','HOME'];
  assert.deepEqual([78,79,81,90,102,110,114,120].map(t=>sampleFlight(t).phase),phases);
  let last=sampleFlight(78);
  assert.ok(last.propellantRemaining>.25);
  for(let i=1;i<=480;i++){
    const f=sampleFlight(78+i/10);
    assert.ok(f.propellantRemaining>0 && f.propellantRemaining<=last.propellantRemaining);
    assert.ok(f.altitude>=0 && f.speed>=0 && f.lift>=0);
    assert.ok(moonRoute(f).x<=moonRoute(last).x+.00001);
    assert.ok(Math.abs(sampleForecast(f.time).remaining-Math.max(0,120-f.time))<.001);
    if(f.time>=120) assert.equal(f.altitude+f.speed+f.flame+f.lift,0);
    last=f;
  }
  assert.equal(moonRoute(last).x,16);
  assert.equal(last.dusk,1);assert.equal(last.gear,1);
  assert.equal(sampleFlight(86).moonRelative,true);
  assert.equal(sampleFlight(100).moonRelative,false);
  assert.ok(sampleFlight(106).heat>0);
  assert.equal(sampleFlight(96).propellantUsed,sampleFlight(100).propellantUsed);
  assert.deepEqual(last,sampleFlight(126));
});
test('five stable camera choices and one director across both legs',()=>{
  assert.deepEqual(FEEDS,['director','pad','earth','moon','chase']);
  for(let t=0;t<=126;t++){
    const f=sampleFlight(t);
    for(const feed of FEEDS) assert.equal(cameraView(feed,f),feed);
    assert.ok(cameraView(directorFeed(f),f));
  }
});
test('the offline launch site is a lightweight GLB',()=>{
  const size=statSync('public/assets/launchpad.glb').size;
  assert.ok(size>10000 && size<3*1024*1024);
});

test('each stair and path junction has just one upper surface in the exported model',async()=>{
  const data=readFileSync('public/assets/launchpad.glb');
  const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  scene.updateMatrixWorld(true);
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,11);
  // Sample off the triangle diagonals, where edges shared by two faces are legitimate.
  for(const sign of [-1,1]) for(const [lateral,radial,y] of [
    [12.5,261.1,0], [12.5,265.1,-6], [7,411.5,-81], [12.5,490,-81], [457.5,449,-81],
  ]) {
    for(const [x,z] of [[lateral,sign*radial],[sign*radial,-lateral]]){
      // Cast below the roofs of the covered walks over the outer paths.
      ray.ray.origin.set(x,y+10,z);
      const hits=ray.intersectObject(scene);
      assert.ok(Math.abs(hits[0]?.point.y-y)<.01,`unexpected surface at ${x},${z}`);
      assert.equal(hits.filter(hit=>Math.abs(hit.point.y-y)<.01).length,1,`overlap at ${x},${z}`);
    }
  }
});

test('the globes reach both poles and orbit limits respond immediately on reversal',async()=>{
  const {CameraControl,SITES}=await import('../src/camera-control.js');
  const camera=new CameraControl();
  for(const view of ['earth','moon']){
    camera.activate(view);
    for(const sign of [-1,1]) {
      camera.pan(0,sign*2);
      assert.ok(Math.abs(camera.pitch+SITES[view].latitude-sign*Math.PI/2)<1e-8);
      const before=camera.pitch;
      camera.pan(0,-sign*.01);
      assert.ok((before-camera.pitch)*sign>0);
    }
  }
});

test('the shared 78 s endpoint is a hold on arrival and ignition on the return timeline',()=>{
  const clock=new MissionClock();
  clock.play();
  assert.equal(clock.tick(100).moonHold,true);
  clock.play();
  const departure=clock.tick(0);
  assert.equal(departure.phase,'REIGNITION');
  assert.equal(sampleForecast(78,true).remaining,42);
  clock.tick(8);
  clock.seek(78,true);
  assert.equal(clock.playing,true);
  assert.equal(clock.tick(0).phase,'REIGNITION');
  clock.seek(78);
  assert.equal(clock.tick(0).moonHold,true);
  assert.equal(clock.playing,false);
});
