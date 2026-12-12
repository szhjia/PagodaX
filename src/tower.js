import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import { TOWER, scrollToWorld } from './calibration.js';
import { towerVertex, towerFragment } from './shaders.js';
import { TIERS, storeyGeometry, crownGeometry, finialGeometry } from './masonry.js';
import { smooth } from './flight.js';
import { landingGear } from './moonscape.js';

export function createTower(assets) {
  const group=new THREE.Group();
  const anchor=scrollToWorld(TOWER.x,TOWER.base);
  group.position.set(anchor.x,anchor.y,20);
  group.rotation.set(TOWER.rotationX,TOWER.rotationY,0);
  group.name='pagodax-vehicle';
  const body=new THREE.Group();
  body.name='seven-complete-storeys';
  group.add(body);
  const uniforms={
    paperMap:{value:assets.paper}, heat:{value:0}, haze:{value:0}, night:{value:0}, lanterns:{value:0},
  };
  function part(name,geometry,y) {
    const material=new THREE.ShaderMaterial({
      uniforms:{...uniforms,baseHeight:{value:y}},
      vertexColors:true, vertexShader:towerVertex, fragmentShader:towerFragment,
      transparent:true, depthWrite:true,
    });
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=name;
    mesh.position.y=y;
    mesh.renderOrder=10;
    body.add(mesh);
  }
  let y=0;
  for(const [level,tier] of TIERS.entries()) {
    part('storey-'+(level+1),storeyGeometry(level),y);
    y+=tier[1];
  }
  part('hipped-roof',crownGeometry(),y);
  part('finial',finialGeometry(),y+24);
  const wire=new THREE.MeshBasicMaterial({color:'#344243',transparent:true,opacity:.78});
  for(const x of [-1,1]) for(const z of [-1,1]) {
    const cable=new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(x*37,y-3,z*37),new THREE.Vector3(x*12,y+4,z*12),
      new THREE.Vector3(x*3,y+43,z*3));
    const mesh=new THREE.Mesh(new THREE.TubeGeometry(cable,18,.29,5,false),wire);
    mesh.name='finial-stay';
    mesh.renderOrder=11;
    body.add(mesh);
  }
  const engines = new THREE.Group(); engines.name = 'nine-engine-propulsion-module'; group.add(engines);
  const gear=landingGear();
  group.add(gear.group);
  const graphite = new THREE.MeshStandardMaterial({ color: '#414d58', roughness: .55, metalness: .56 });
  const titanium = new THREE.MeshStandardMaterial({ color: '#b9c2c8', roughness: .38, metalness: .35 });
  const hot = new THREE.MeshBasicMaterial({ color: '#f5b675' });
  function box(width,height,depth,x,y,z,mat=graphite) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width,height,depth), mat);
    mesh.position.set(x,y,z); mesh.renderOrder=12; engines.add(mesh); return mesh;
  }
  box(161,8,161,0,-4,0); box(141,10,141,0,-31,0);
  for (const sign of [-1,1]) {
    box(151,2,3,0,-9,sign*74,hot); box(3,2,151,sign*74,-9,0,hot);
    for (const x of [-60,-20,20,60]) {
      const strut=box(5,29,5,x,-19,sign*65,titanium); strut.rotation.z=x>0?-.28:.28;
      box(2,19,2,x,-19,sign*68,hot);
    }
  }
  // Static heat shielding and cable trunks along all four faces.
  for(let face=0;face<4;face++){
    const theta=face*Math.PI*.5;
    for(let j=-3;j<=3;j++){
      const x=j*20;
      const panel=box(18,13,4,0,-19,0,j%2?graphite:titanium);
      panel.position.x=x*Math.cos(theta)+64*Math.sin(theta);
      panel.position.z=64*Math.cos(theta)-x*Math.sin(theta);
      panel.rotation.y=theta;
    }
  }
  const bellProfile=[[12,-27],[11,-25],[8,-18],[6,-10],[5,-5],[5,-1]].map(([x,y])=>new THREE.Vector2(x,y));
  const bellGeometry=new THREE.LatheGeometry(bellProfile,24);
  const ringGeometry=new THREE.TorusGeometry(10.6,.9,6,24);
  const throatGeometry=new THREE.CircleGeometry(9,20);
  const plasma=new THREE.MeshBasicMaterial({ color: '#fff0c7', side: THREE.DoubleSide });
  for(let i=0;i<9;i++) {
    const angle=(i-1)*Math.PI/4;
    const x=i?Math.sin(angle)*43:0,z=i?Math.cos(angle)*43:0;
    const bell=new THREE.Mesh(bellGeometry,graphite); bell.position.set(x,-31,z); bell.renderOrder=13; engines.add(bell);
    const ring=new THREE.Mesh(ringGeometry,titanium); ring.rotation.x=Math.PI/2; ring.position.set(x,-56,z); ring.renderOrder=14; engines.add(ring);
    for(let h=0;h<3;h++){
      const band=ring.clone();
      band.scale.setScalar(.52+h*.12);
      band.position.y=-38-5*h;
      engines.add(band);
    }
    const pipe=new THREE.CatmullRomCurve3([new THREE.Vector3(x,-42,z+5),
      new THREE.Vector3(x+5,-37,z+8), new THREE.Vector3(x+11,-33,z+5),new THREE.Vector3(x+14,-30,z)]);
    engines.add(new THREE.Mesh(new THREE.TubeGeometry(pipe,10,1.2,5),titanium));
    const throat=new THREE.Mesh(throatGeometry,plasma); throat.rotation.x=Math.PI/2; throat.position.set(x,-57,z); throat.renderOrder=14; engines.add(throat);
  }
  // Each static material submits once, regardless of nozzle count.
  for(const material of [graphite,titanium,hot,plasma]){
    const parts=engines.children.filter(child=>child.material===material);
    const packed=parts.map(mesh=>{
      mesh.updateMatrix();
      return mesh.geometry.clone().applyMatrix4(mesh.matrix);
    });
    const assembly=new THREE.Mesh(mergeGeometries(packed),material);
    assembly.renderOrder=12;
    engines.remove(...parts);
    engines.add(assembly);
    packed.forEach(g=>g.dispose());
  }
  return {
    group,
    update(frame,detail=false) {
      group.position.y=anchor.y+frame.lift;
      group.rotation.x=frame.space||detail||frame.returning ? 0 : TOWER.rotationX;
      engines.visible=frame.space || detail || frame.lift>5;
      gear.update(detail&&!frame.returning?1-smooth(12,16,frame.time):frame.gear);
      uniforms.night.value=smooth(34,48,frame.time)*(1-.76*smooth(106,119,frame.time));
      uniforms.lanterns.value=frame.lanterns;
      uniforms.heat.value=frame.flame+frame.heat*2;
      uniforms.haze.value=frame.haze*(1-frame.cloudClearance)*(1-frame.padClearance)*.07;
      plasma.color.setRGB(.18+frame.flame*1.3,.20+frame.flame*.9,.21+frame.flame*.4);
    },
  };
}
