import * as THREE from 'three';
import { SITES } from './camera-control.js';
import { noise } from './shaders.js';
import { ORBIT_TIME, TRANSFER_TIME, DESCENT_TIME, smooth } from './flight.js';

// Distant bodies are analytic spheres in the sky pass. A radius of 1 spans
// one frame height. This keeps the limb circular on every display and avoids
// putting the near-field camera and astronomical distances in one depth buffer.
const skyFragment = /* glsl */`
uniform sampler2D dayMap, nightMap, moonMap, paperMap;
uniform vec3 earth, moon;
uniform vec2 pan;
uniform float aspect, zoom, spin, drift, time, air, moonOpacity, tilt, inspect, heat;
varying vec2 uvScreen;
${noise}
float stars(vec2 p) {
  vec2 cell=floor(p);
  float seed=hash(cell);
  vec2 d=fract(p)-.15-.7*vec2(hash(cell+113.),hash(cell-19.));
  float r=dot(d,d);
  return smoothstep(.78,1.,seed)*(.02+.64*pow(seed,52.))*
    (exp(-r*800.)+.065*exp(-r*68.))*(.84+.16*sin(time*1.9+seed*513.));
}
vec2 globe(vec3 normal, float longitude, float tilt) {
  float c=cos(tilt), s=sin(tilt);
  vec3 n=vec3(normal.x,mat2(c,s,-s,c)*normal.yz);
  return vec2(.5+longitude+atan(n.x,n.z)/6.2831853,.5+asin(clamp(n.y,-1.,1.))/3.1415926);
}
vec3 blueMarble(vec2 p, vec3 sky) {
  float d=length(p);
  float sun=clamp(.53+dot(p,vec2(-.38,.49)),.04,1.);
  vec3 blue=vec3(.06,.41,1.);
  // Thin turquoise scattering layer and a broader, much dimmer halo.
  float h=abs(d-1.);
  sky+=blue*sun*(.34*exp(-h*97.)+.04*exp(-h*19.)+.006*exp(-h*5.));
  if(d>1.) return sky;
  vec3 n=vec3(p,sqrt(max(0.,1.-d*d)));
  vec2 uv=globe(n,spin,tilt);
  float lod=max(0.,log2(.45/(earth.z*zoom*max(.32,n.z))));
  vec3 day=textureLod(dayMap,uv,lod).rgb;
  vec3 night=textureLod(nightMap,uv,lod).rgb;
  float l=dot(n,normalize(vec3(-.86,.58,.48)));
  vec2 wind=vec2(.0025*sin(uv.y*32.+time*.04),.002);
  float cloud=smoothstep(.51,.94,textureLod(dayMap,uv+wind,lod).r);
  float ocean=smoothstep(.016,.14,day.b-day.r);
  day+=ocean*vec3(.23,.32,.41)*pow(max(dot(n,normalize(vec3(-.5,.31,1.))),0.),42.);
  day+=.21*cloud;
  float diffuse=smoothstep(-.22,.26,l);
  float rim=pow(1.-n.z,2.5);
  float lights=smoothstep(.06,.8,night.r);
  vec3 dark=vec3(.001,.003,.010)+vec3(1.,.40,.095)*lights*.90;
  vec3 albedo=day*vec3(.88,1.02,1.08)+vec3(.007,.042,.12)*(1.-day.r);
  vec3 color=mix(dark,albedo*(.21+.87*max(l,0.)),diffuse);
  color+=blue*(.085+sun*1.3)*rim;
  color+=vec3(.42,.70,.94)*pow(rim,3.)*sun;
  return color;
}
vec3 lunarDisc(vec2 p, vec3 sky) {
  float d=length(p);
  if(d>1.) return sky;
  vec3 n=vec3(p,sqrt(max(0.,1.-d*d)));
  vec2 uv=globe(n,inspect>.5?spin:.02,inspect>.5?tilt:-.07);
  // Texture gradients across the limb are undefined where adjacent fragments
  // have already returned. Choose a mip explicitly to keep stills repeatable.
  float lod=max(0.,log2(.45/(moon.z*zoom*max(.32,n.z))));
  vec3 rock=textureLod(moonMap,uv,lod).rgb;
  // Adapt to the bright near surface before the local regolith comes into view.
  if(inspect<.5) rock *= 1. - .42 * smoothstep(60.,63.,time)*(1.-smoothstep(86.,91.,time));
  if(inspect>.5){
    vec2 stepUV=vec2(1./2048.,0.);
    vec2 relief=vec2(textureLod(moonMap,uv-stepUV,lod).r-textureLod(moonMap,uv+stepUV,lod).r,
                     textureLod(moonMap,uv-stepUV.yx,lod).r-textureLod(moonMap,uv+stepUV.yx,lod).r);
    n=normalize(n+vec3(relief*1.6,0.));
    rock*=.93+.16*fbm(uv*3200.);
  }
  float l=dot(n,normalize(vec3(-.9,.42,.38)));
  return rock*(vec3(.034,.042,.064)+vec3(1.32,1.26,1.14)*smoothstep(-.05,.88,l))
    +vec3(.002,.003,.007);
}
void main(){
  vec2 p=(uvScreen/zoom+pan)*vec2(aspect,1.);
  vec2 sky=p+vec2(drift,time*.002);
  float cloud=fbm(sky*vec2(4.,10.)+fbm(sky*3.));
  float filament=fbm(sky*vec2(27.,73.)+cloud*4.);
  float lane=sky.y-.32*sky.x-.08+(cloud-.5)*.3;
  float galaxy=exp(-lane*lane*13.)*pow(cloud,.8)*filament;
  vec3 color=vec3(.0013,.003,.009)+galaxy*vec3(.026,.04,.074);
  color+=vec3(.86,.94,1.)*(stars(sky*34.)*1.6+stars(sky*74.)*(.52+galaxy*3.));
  color+=vec3(1.,.68,.36)*stars(sky*17.9)*.88;
  if(earth.z>0.) color=blueMarble((p-earth.xy)/earth.z,color);
  if(moon.z>0.) color=mix(color,lunarDisc((p-moon.xy)/moon.z,color),moonOpacity);
  if(air>0.) {
    vec2 q=p+vec2(.03*time,.06*time+.0024*pow(max(0.,time-18.),2.));
    float streak=fbm(q*vec2(4.,16.));
    float mist=fbm(q*vec2(2.,6.)+streak*.3);
    float grain=texture2D(paperMap,q*.7).r-.55;
    vec3 haze=mix(vec3(.046,.115,.154),vec3(.94,.86,.68),smoothstep(.23,.84,mist+.14*streak));
    vec3 skyBlue=mix(vec3(.22,.45,.59),vec3(.006,.048,.105),smoothstep(-.55,.43,p.y));
    float edge=smoothstep(.03,.52,air-p.y*.42-.22+mist*.28);
    color=mix(color,mix(skyBlue,haze+grain*.075,edge),air);
  }
  float blaze=fbm(vec2(p.x*14.,p.y-time*3.));
  color+=heat*vec3(.85,.16,.032)*(.16+.8*blaze)*exp(-dot(p,p)*5.);
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}`;

export function createSky(assets) {
  const uniforms = {
    dayMap: { value: assets.earth }, nightMap: { value: assets.night },
    moonMap: { value: assets.moon }, paperMap: { value: assets.paper }, moonOpacity: { value: 1 },
    earth: { value: new THREE.Vector3() }, moon: { value: new THREE.Vector3() },
    pan: { value: new THREE.Vector2() }, zoom: { value: 1 }, aspect: { value: 1 },
    tilt:{value:-.38},inspect:{value:0},heat:{value:0},
    time: { value: 0 }, spin: { value: 0 }, drift: { value: 0 }, air: { value: 0 },
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false, fragmentShader: skyFragment,
    vertexShader: 'varying vec2 uvScreen; void main(){uvScreen=uv-.5;gl_Position=vec4(position.xy,1.,1.);}',
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  function update(frame, feed, aspect, pose, view, horizon=0, control) {
    const { time } = frame;
    const chase = feed === 'chase';
    const wide = Math.min(aspect, 2.2);
    const orbit = smooth(ORBIT_TIME, TRANSFER_TIME, time);
    const travel = smooth(TRANSFER_TIME, DESCENT_TIME, time);
    uniforms.aspect.value = aspect;
    uniforms.zoom.value = pose.zoom;
    uniforms.pan.value.set(pose.x / view.width, pose.y / view.height);
    uniforms.time.value = time;
    uniforms.spin.value = .225 + .014 * Math.min(time - ORBIT_TIME, 14);
    uniforms.drift.value = time * .006 + travel * .38 + (chase ? .5 : 0);
    uniforms.air.value = 1 - smooth(34, ORBIT_TIME, time);
    const earth = uniforms.earth.value, moon = uniforms.moon.value;
    moon.set(0, 0, 0);
    uniforms.inspect.value=0;
    uniforms.heat.value=frame.heat;
    uniforms.tilt.value=-.38;
    if(feed==='earth'||feed==='moon'){
      const home=feed==='earth';
      const {latitude,longitude}=SITES[feed];
      const tilt=THREE.MathUtils.clamp(-latitude-control.pitch,-Math.PI/2,Math.PI/2);
      const radius=.408*Math.min(1,aspect);
      uniforms.inspect.value=1;
      uniforms.tilt.value=tilt;
      uniforms.spin.value=(longitude+control.yaw)/(2*Math.PI);
      uniforms.air.value=uniforms.heat.value=0;
      uniforms.moonOpacity.value=1;
      earth.set(0,0,0);
      (home?earth:moon).set(0,0,radius);
      // Invert globe() to project the landmark. Cull it on the far hemisphere.
      const x=-Math.cos(latitude)*Math.sin(control.yaw);
      const y=Math.sin(latitude), z=Math.cos(latitude)*Math.cos(control.yaw);
      const sy=Math.cos(tilt)*y+Math.sin(tilt)*z;
      const depth=-Math.sin(tilt)*y+Math.cos(tilt)*z;
      return {x:.5+x*radius*pose.zoom/aspect,y:.5-sy*radius*pose.zoom,depth};
    }
    if(frame.returning){
      const coast=frame.transfer, leaving=smooth(84,90,time);
      const entry=smooth(99,109,time);
      uniforms.air.value=smooth(104,111,time);
      uniforms.moonOpacity.value=1-frame.surfaceDetail;
      uniforms.spin.value=.421-.12*smooth(90,107,time);
      earth.set(THREE.MathUtils.lerp((chase?1:-1)*wide*(chase?.28:.274),-.23*wide,leaving)*(1-entry),
        .223-.18*leaving-1.56*entry,THREE.MathUtils.lerp(chase?.092:.127,.142,leaving)+.25*coast+1.28*entry);
      const r=2.8*(1-leaving)+.29*(1-coast)+.052;
      moon.set(wide*leaving*(.26+.47*coast),THREE.MathUtils.lerp(horizon-r,.14,leaving),r);
      return;
    }
    if (!frame.space || chase) {
      // Looking down across the limb from the moving escort camera.
      earth.set(-.42 - travel * 1.4, -1.51 - orbit * .16 - travel * .33, 1.62 - travel * .65);
      if (frame.space) moon.set(.28 * wide, .24, .047 + .14 * travel);
    } else {
      earth.set(wide * (-.212 - .06 * orbit - .43 * travel), .028 + orbit * .004 - .24 * travel,
        (.397 - .074 * orbit - .23 * travel) * Math.min(1, aspect * .62));
      moon.set(wide * (.62 - .19 * smooth(52,55,time) - .21 * travel), .20 - .07 * travel, .04 + .34 * travel);
    }

    // Grow the sphere about its upper limb so the same edge levels into the
    // horizon. Only the distant rock gives way to the local terrain pass.
    uniforms.moonOpacity.value = 1 - smooth(.3, 1, frame.surfaceDetail);
    if (frame.surfaceDetail === 1) moon.z = 0;
    else if (frame.approach > 0) {
      const level = smooth(DESCENT_TIME - 3, DESCENT_TIME, time);
      const limb = THREE.MathUtils.lerp(moon.y + moon.z, horizon, level);
      moon.x *= 1 - frame.approach;
      // Let the initial push toward the Moon settle as the lens levels.
      // The second push flattens the limb while the ground comes into focus.
      const flatten = smooth(DESCENT_TIME - .6, DESCENT_TIME + 2.8, time);
      moon.z *= Math.exp(1.6 * level + 2.6 * flatten);
      moon.y = limb - moon.z;
    }
    // Earth has left the frame at this point. Bring it back over the ridge
    // from the side as the camera turns, out of shot again for the top view.
    if (time >= DESCENT_TIME - 1.5) {
      const rise = smooth(DESCENT_TIME - 1.5, DESCENT_TIME + 3, time);
      const settle = smooth(DESCENT_TIME, 76, time);
      earth.set((chase ? 1 : -1) * wide * THREE.MathUtils.lerp(.69, chase ? .28 : .274, rise),
        Math.max(.17 + .035 * rise + .018 * settle, horizon + .145),
        (chase ? .092 : .127) * Math.min(1, aspect));
    }
  }
  return { mesh, update };
}
