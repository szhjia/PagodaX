import * as THREE from 'three';
import { smooth } from './flight.js';

// Size of the landing struts from the tower base to the soles of the pads.
export const FOOT_HEIGHT = 96;
function randomSequence() {
  let seed = 652;
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function terrain(assets, random) {
  const group = new THREE.Group();
  const grid = Float32Array.from({ length: 256 * 256 }, random);
  function noise(x, z) {
    const i = Math.floor(x), j = Math.floor(z);
    const r = (a,b) => grid[(a & 255) + (b & 255) * 256];
    const s = smooth(0,1,x-i), t = smooth(0,1,z-j);
    return ((1-s)*r(i,j) + s*r(i+1,j)) * (1-t) + ((1-s)*r(i,j+1) + s*r(i+1,j+1)) * t;
  }
  const craters = [[-323, 160, 115], [246, 294, 88], [515,-430,224], [-510,-643,194]];
  for (let i=0; i<84; i++) {
    const a = random()*Math.PI*2, r = 230+random()*2300;
    craters.push([Math.sin(a)*r, Math.cos(a)*r, 31+random()*Math.min(245,r*.25)]);
  }
  function elevation(x,z) {
    const radius = Math.hypot(x,z);
    const ridge = smooth(1100,3100,radius);
    const relief = .46*noise(x/760,z/760) + .30*noise(x/335,z/335) + .15*noise(x/140,z/140)
      + .06*noise(x/57,z/57) + .03*noise(x/22,z/22);
    let h = ridge*(relief*relief*530-95) + (relief-.5)*72 + noise(x/21,z/21)*3;
    for (const [cx,cz,r] of craters) {
      const dx = (x-cx)/r, dz = (z-cz)/r;
      const d2 = dx*dx+dz*dz;
      if (d2 > 2) continue;
      const d = Math.sqrt(d2);
      h += r*(.13*Math.exp(-((d-1)**2)*39)-.25*(1-smooth(.19,1,d)));
    }
    return h*smooth(155,360,radius);
  }
  // More vertices under the lander, with coarser ridges all the way to the horizon.
  const geometry = new THREE.PlaneGeometry(2,2,256,256).rotateX(-Math.PI/2);
  const positions = geometry.attributes.position;
  const expand = u => u*1024 + u**3*5100;
  const colors = [];
  for (let i=0; i<positions.count; i++) {
    const x=expand(positions.getX(i)), z=expand(positions.getZ(i));
    const y=elevation(x,z);
    positions.setXYZ(i,x,y,z);
    const v=.19+.12*noise(x/153,z/153)+.10*noise(x/37,z/37)+.065*random();
    colors.push(v*.91,v,v*1.15);
    geometry.attributes.uv.setXY(i,x/142,z/142);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    vertexColors:true, roughness:1, map:assets.paper, bumpMap:assets.paper, bumpScale:2.45,
  }));
  ground.receiveShadow = true;
  ground.material.transparent=true;
  group.add(ground);

  const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),
    new THREE.MeshStandardMaterial({ color: '#747881', flatShading:true, roughness:1 }), 1250);
  const rock = new THREE.Object3D();
  for (let i=0; i<rocks.count; i++) {
    const a = random()*Math.PI*2, r=165+random()*1200;
    const x=r*Math.cos(a),z=r*Math.sin(a);
    const size=1+random()**5*(r<350 ? 9 : 22);
    rock.position.set(x,elevation(x,z),z);
    rock.scale.set(size,size*.75,size*1.25);
    rock.rotation.set(random(),random()*6.28,random());
    rock.updateMatrix();
    rocks.setMatrixAt(i,rock.matrix);
    rocks.setColorAt(i,new THREE.Color().setScalar(.4+random()*.6));
  }
  rocks.receiveShadow=rocks.castShadow=true;
  rocks.material.transparent=true;
  rocks.renderOrder=1;
  group.add(rocks);
  return {group,ground,rocks};
}

// Soil ejected in low ballistic arcs. Every particle has an absolute birth
// time so a seek into the dust cloud reproduces the same spread.
function createDust(random) {
  const geometry = new THREE.BufferGeometry();
  const points = [];
  for(let i=0; i<3600; i++) points.push(random(),random(),random());
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  const material = new THREE.ShaderMaterial({
    uniforms:{ time:{value:0}, density:{value:0} },
    vertexShader:`
      uniform float time, density;
      varying float alpha;
      void main() {
        float age=time-position.x*6.;
        float t=clamp(age,0.,2.8);
        float a=position.y*6.2831853;
        float r=46.+t*(72.+position.z*104.);
        float h=t*(8.+position.z*26.)-12.5*t*t;
        vec4 p=modelViewMatrix*vec4(cos(a)*r,h+3.,sin(a)*r,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((12.+16.*t)*1000./max(1.,-p.z),2.,64.);
        alpha=density*.22*smoothstep(0.,.19,age)*smoothstep(-2.,5.,h)*(1.-t/2.8);
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        vec2 p=gl_PointCoord-.5;
        gl_FragColor=vec4(.85,.79,.71,alpha*(1.-smoothstep(.03,.24,dot(p,p))));
      }`,
    transparent:true,depthWrite:false,
  });
  const dust = new THREE.Points(geometry,material);
  dust.frustumCulled=false;
  dust.renderOrder=31;
  return dust;
}

export function createMoonscape(assets, anchor) {
  const random=randomSequence();
  const {group,ground,rocks}=terrain(assets, random);
  group.name='sea-of-tranquility';
  group.position.set(anchor.x,anchor.y-FOOT_HEIGHT,20);
  const dust=createDust(random);
  group.add(dust);
  const light=new THREE.PointLight(0xff9741,0,560);
  light.position.set(0,95,0);
  group.add(light);
  function update(frame) {
    group.visible=frame.surfaceDetail>0;
    ground.material.opacity=frame.surfaceDetail;
    rocks.material.opacity=frame.surfaceDetail;
    dust.visible=frame.dust>0;
    dust.material.uniforms.time.value=frame.returning?(frame.time-78)*1.6:frame.time-66;
    dust.material.uniforms.density.value=frame.dust;
    light.intensity=frame.flame*(1-smooth(0,300,frame.lift))*29000;
  }
  return { group, update };
}

export function landingGear() {
  const group = new THREE.Group();
  group.name='landing-gear';
  const bright=new THREE.MeshStandardMaterial({color:'#dfc398',metalness:.28,roughness:.56});
  const dark=new THREE.MeshStandardMaterial({color:'#70675a',metalness:.22,roughness:.71});
  const pole=new THREE.CylinderGeometry(1,1,1,8);
  const pad=new THREE.CylinderGeometry(11,17,5,12);
  const legs=[];
  for(const x of [-1,1]) for(const z of [-1,1]) {
    const sole=new THREE.Mesh(pad,dark);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(6,10,5,12),bright);
    hub.position.y=5;
    sole.add(hub);
    group.add(sole);
    const rods=[];
    for(const [u,v,y] of [[70,70,-6],[32,65,-32],[65,32,-32]]) {
      const rod=new THREE.Mesh(pole,y===-6?bright:dark);
      const cuff=new THREE.Mesh(new THREE.CylinderGeometry(1.35,1.35,.32,8),y===-6?dark:bright);
      cuff.position.y=.13;
      rod.add(cuff);
      group.add(rod);
      rods.push({rod, hinge:new THREE.Vector3(u*x,y,v*z)});
    }
    legs.push({x,z,sole,rods});
  }
  const up=new THREE.Vector3(0,1,0), direction=new THREE.Vector3();
  let previous;
  function update(extension) {
    group.visible=extension>0;
    if (extension===previous) return;
    previous=extension;
    for(const {x,z,sole,rods} of legs) {
      const reach=53+53*extension;
      sole.position.set(reach*x,-34-(FOOT_HEIGHT-36.5)*extension,reach*z);
      for(const {rod,hinge} of rods) {
        direction.subVectors(sole.position,hinge);
        rod.position.lerpVectors(hinge,sole.position,.5);
        rod.scale.set(2.8,direction.length(),2.8);
        rod.quaternion.setFromUnitVectors(up,direction.normalize());
      }
    }
  }
  return {group,update};
}
