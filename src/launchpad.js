import * as THREE from 'three';
import { noise } from './shaders.js';
import { smooth } from './flight.js';
import { FOOT_HEIGHT } from './moonscape.js';

// Pigments are baked into the Blender prototypes. Keep brush marks in world
// coordinates so they don't slide across the buildings when orbiting.
const inkVertex = /* glsl */`
varying vec3 world, tone;
void main(){
  tone=color.rgb;
  vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
  world=p.xyz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const inkFragment = /* glsl */`
uniform sampler2D paper, contact;
uniform float haze,dusk,lamps,time,power,lake,shadow;
uniform vec3 origin;
varying vec3 world,tone;
${noise}
void main(){
  vec3 p=world-origin;
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  vec2 uv=p.xz+vec2(.61,1.)*p.y;
  float grain=texture2D(paper,uv/183.).r-.5;
  float wash=fbm(uv*.025);
  float key=dot(n,normalize(vec3(-.7,.82,.33)));
  float shade=.55+.49*max(0.,key);
  vec3 c=tone*(.82+grain*.32+wash*.35)*shade;
  float dist=length(p.xz);
  float isLight=step(.95,tone.r)*step(.35,tone.g);
  float row=smoothstep(.0,.55,lamps-.38*fract((p.x+p.z)*.0012));
  c=mix(c,c*vec3(.58,.46,.54)+vec3(.007,.012,.033)+max(key,0.)*tone*vec3(.73,.23,.07),dusk);
  c=mix(c,c*vec3(.44,.45,.48),isLight*(1.-row));
  c+=isLight*row*vec3(1.8,.59,.09);
  // A soft wash of reflected lantern light on the adjacent stone.
  vec2 nearest=abs(p.xz)-vec2(83.,405.);
  nearest.y-=clamp(floor(nearest.y/53.+.5),0.,6.)*53.;
  float bounce=exp(-dot(nearest,nearest)*.00047)+exp(-dot(abs(p.xz)-233.,abs(p.xz)-233.)*.00082);
  c+=bounce*lamps*(1.-smoothstep(3.,53.,p.y))*vec3(.56,.21,.04);
  if(lake>.5){
    vec2 ripple=uv*vec2(.012,.063);
    float bands=fbm(ripple+fbm(uv*.013)*1.6+time*.011);
    float sun=pow(max(0.,dot(normalize(p.xz),normalize(vec2(-.5,-1.)))),27.);
    c=mix(vec3(.18,.31,.32),vec3(.044,.072,.119),dusk);
    c+=vec3(.38,.32,.18)*smoothstep(.44,.77,bands)*(.18+sun*.88);
    float bankLight=pow(fbm(p.xz*.012+bands*.85),4.);
    float fringe=1.-smoothstep(755.,1230.,max(abs(p.x),abs(p.z)));
    float highlights=smoothstep(.42,.86,bands);
    c+=vec3(1.,.38,.054)*lamps*bankLight*2.2*highlights*(.65+.75*fringe);
    c+=vec3(.26,.12,.06)*lamps*pow(bands,3.);
  }
  if(p.y < -73. && max(abs(p.x),abs(p.z))<850.){
    float shadeMap=texture2D(contact,p.xz/1700.+.5).r;
    c*=1.-shadeMap*.64;
  }
  float shadowRadius=length(vec2(p.x-.52*p.z,p.z*.47)-vec2(0.,27.));
  c*=1.-shadow*.45*(1.-smoothstep(56.,150.,shadowRadius))*(1.-step(9.,p.y));
  c+=vec3(1.,.28,.03)*power*exp(-dist*dist*.000045);
  float fog=smoothstep(520.,3740.,dist)*(.57+.15*haze)+haze*.044;
  // The more distant slopes dissolve into the brushwork of the sky.
  fog+=.17*smoothstep(2120.,3550.,dist)*(.6+.4*wash);
  c=mix(c,mix(vec3(.82,.77,.62),vec3(.48,.26,.23),dusk),fog);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

// A continuous azimuth domain gives the far ridges a seamless 360° horizon.
const mountains = /* glsl */`
uniform sampler2D paper;
uniform float dusk,haze;
varying vec3 ray;
${noise}
void main(){
  vec3 d=normalize(ray);
  vec2 a=normalize(d.xz);
  float sun=distance(d,normalize(vec3(-.5,.148,-1.)));
  float clouds=fbm(d.xz*5.+d.y*16.);
  float grain=texture2D(paper,gl_FragCoord.xy/520.).r-.5;
  vec3 rice=mix(vec3(.91,.854,.726),vec3(.85,.448,.269),dusk);
  vec3 sky=mix(rice,mix(vec3(.28,.48,.53),vec3(.052,.085,.195),dusk),smoothstep(.0,.55,d.y+.13*clouds));
  sky+=vec3(1.,.5,.14)*dusk*(.48*exp(-sun*6.)+.93*(1.-smoothstep(.049,.052,sun)));
  for(int i=0;i<5;i++){
    float k=float(i);
    float h=.27-.044*k-.22*fbm(a*3.8+39.*k)-.075*fbm(a*31.+4.*k)-.015*fbm(a*180.);
    float wash=.08*clouds+.08*fbm(a*25.+vec2(12.,1.)*d.y*27.);
    vec3 ridge=mix(vec3(.024,.079,.086),rice,.63-.12*k+wash+.1*haze);
    sky=mix(sky,ridge,1.-smoothstep(h-.009,h+.002,d.y));
  }
  sky=mix(sky,rice,(.23+.24*haze)*exp(-abs(d.y+.03)*9.));
  gl_FragColor=vec4(sky*(1.+grain*.21),1.);
  #include <colorspace_fragment>
}`;

// Bake static contact shadows from the pivots in the Blender file once.
// A single courtyard map avoids a second shadow pass for hundreds of meshes.
function courtyardShadows(pad) {
  const map=document.createElement('canvas');
  map.width=map.height=512;
  const ctx=map.getContext('2d');
  ctx.translate(256,256);
  ctx.scale(512/1700,512/1700);
  const radius={Pine:100,Maple:78,Hall:206,'Bell-tower':156,Silk_lantern:27};
  pad.traverse(item=>{
    const {x,z}=item.position;
    if(!item.isMesh||Math.max(Math.abs(x),Math.abs(z))>760) return;
    const r=radius[item.name.replace(/[._]?\d+$/,'')];
    if(!r)return;
    const size=r*item.scale.x;
    ctx.save();
    ctx.translate(x+size*.23,z-size*.14);
    ctx.rotate(-.43);
    ctx.scale(size*1.24,size*.83);
    const wash=ctx.createRadialGradient(0,0,0,0,0,1);
    wash.addColorStop(0,'#ffffffe6');
    wash.addColorStop(.52,'#ffffff85');
    wash.addColorStop(1,'#ffffff00');
    ctx.fillStyle=wash;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  });
  const texture=new THREE.CanvasTexture(map);
  texture.flipY=false;
  texture.premultiplyAlpha=true;
  return texture;
}

export function createLaunchpad(assets,anchor) {
  const group=new THREE.Group();
  group.name='Chang’an';
  group.position.set(anchor.x,anchor.y-FOOT_HEIGHT-3.5,20);
  const contact=courtyardShadows(assets.pad);
  const uniforms={paper:{value:assets.paper},contact:{value:contact},origin:{value:group.position}};
  for(const id of ['haze','dusk','lamps','time','power','shadow']) uniforms[id]={value:0};
  const batches=new Map();
  assets.pad.updateMatrixWorld();
  assets.pad.traverse(obj=>{
    if(!obj.isMesh)return;
    if(!batches.has(obj.geometry)) batches.set(obj.geometry,[]);
    batches.get(obj.geometry).push(obj);
  });
  const outside=[];
  for(const [geometry,parts] of batches){
    const material=new THREE.ShaderMaterial({vertexShader:inkVertex,fragmentShader:inkFragment,
      vertexColors:true,side:THREE.DoubleSide,uniforms:{...uniforms,lake:{value:parts[0].name==='Lake'?1:0}}});
    // Split the distant ring from the courtyard so quality reduction never
    // removes the buildings, trees or rails under the viewer.
    const rings=[[],[]];
    for(const part of parts){
      rings[part.position.length()>1400?1:0].push(part);
      part.material.dispose();
    }
    rings.forEach((ring,i)=>{
      if(!ring.length)return;
      const mesh=new THREE.InstancedMesh(geometry,material,ring.length);
      ring.forEach((item,j)=>mesh.setMatrixAt(j,item.matrixWorld));
      mesh.name=ring[0].name;
      group.add(mesh);
      if(i&&ring.length>36) outside.push(mesh);
    });
  }
  const sky=new THREE.Mesh(new THREE.SphereGeometry(12500,32,16),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,uniforms,fragmentShader:mountains,
    vertexShader:'varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  }));
  sky.renderOrder=-12;
  group.add(sky);
  function update(frame,lens,onSite){
    uniforms.haze.value=frame.haze;
    uniforms.dusk.value=frame.dusk;
    uniforms.time.value=frame.time;
    uniforms.lamps.value=smooth(109,124,frame.time);
    uniforms.power.value=onSite?frame.flame*(1-smooth(0,570,frame.lift)):0;
    uniforms.shadow.value=onSite?1-smooth(0,660,frame.lift):0;
    sky.position.copy(lens.position).sub(group.position);
  }
  function reduceQuality(){ for(const mesh of outside) mesh.count=Math.ceil(mesh.count*.55); }
  return {group,update,reduceQuality,dispose:()=>contact.dispose()};
}

export function positionSite(lens,frame,anchor,control,pose,aspect,view,feed) {
  const locked=feed==='chase'||feed==='satellite';
  const pitch=locked?(feed==='chase'?.18:.91):(.207+control.pitch);
  const yaw=locked?(feed==='chase'?-.67:.62):control.yaw;
  const returnZoom=frame.returning&&control.current==='director'?smooth(114,120,frame.time):1;
  const height=(locked?feed==='chase'?824:1490:1290-430*returnZoom)/Math.min(1,aspect);
  const radius=height/(2*Math.tan(THREE.MathUtils.degToRad(lens.fov/2)));
  const center=new THREE.Vector3(anchor.x,anchor.y+(locked?frame.lift+158:124+328*(1-returnZoom)),20);
  lens.position.setFromSphericalCoords(radius,Math.PI/2-pitch,yaw).add(center);
  lens.lookAt(center);
  lens.zoom=pose.zoom;
  lens.setViewOffset(aspect,1,aspect*pose.x/view.width*pose.zoom,-pose.y/view.height*pose.zoom,aspect,1);
  lens.updateMatrixWorld();
}
