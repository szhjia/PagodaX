export const noise = /* glsl */`
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise2(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
}
float fbm(vec2 p) { return .55*noise2(p)+.28*noise2(p*2.03)+.17*noise2(p*4.13); }
`;

export const scrollVertex = /* glsl */`
varying vec2 vScroll;
void main() {
  vScroll=position.xy/vec2(2040.,1536.)+.5;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

export const scrollFragment = /* glsl */`
uniform sampler2D reliefMap, courtMap, riverMap, paperMap;
uniform float dusk, hazeAmount, time, flame, lift, airPressure, ignitionAge, foreground, clearance, viewMode, engineBase;
varying vec2 vScroll;
${noise}
void main() {
  vec2 uv=clamp(vScroll,vec2(.0005),vec2(.9995));
  vec2 p=(uv-.5)*vec2(2040.,1536.);
  vec2 engine=vec2(1054./2040.,engineBase+lift/1536.);
  vec2 dist=(uv-engine)*vec2(15.,13.);
  float scattered=exp(-dot(dist,dist))*flame;
  float grain=texture2D(paperMap,p/620.).r-.55;
  vec3 paper=vec3(.883,.844,.714);
  vec3 ink=vec3(.009,.032,.034);
  vec3 color;
  float alpha=1.;
  if(foreground>.5) {
    vec4 river=texture2D(riverMap,uv);
    alpha=river.a;
    color=river.rgb;
    float bloom=fbm(p*vec2(.019,.04));
    color+=vec3(.036,.049,.045)*bloom*bloom*(1.-color);
  } else if(viewMode>.5) {
    // Broken horizontal ink strokes get more widely spaced above the clouds.
    vec2 q=vec2(vScroll.x*6.,vScroll.y*6.);
    float clouds=fbm(q*vec2(1.,2.8)+vec2(time*.027,0.));
    float streak=fbm(q*vec2(1.6,16.));
    float light=smoothstep(.24,.83,clouds+.18*streak);
    color=mix(vec3(.064,.124,.138),paper,light*.66+.34*(1.-clearance));
    grain=texture2D(paperMap,vScroll*vec2(3.,2.)).r-.55;
  } else {
    vec2 delta=(uv-vec2(engine.x,engineBase+.14))*vec2(1.,1.33);
    float d=length(delta);
    float wave=(d-.035-ignitionAge*.018)/.026;
    uv+=delta/max(.001,d)*exp(-wave*wave)*airPressure*.003*sin(d*210.-ignitionAge*6.);
    uv.x+=sin(uv.y*380.+time*17.)*.0008*scattered;
    float mist=fbm(p*vec2(.004,.029)+vec2((1.-hazeAmount)*.43,0.));
    float ridge=texture2D(reliefMap,uv+vec2(.0007,.0012)*grain).r;
    float wash=smoothstep(.38,.8,mist);
    vec3 sky=mix(paper,vec3(.40,.53,.52),smoothstep(180.,745.,p.y));
    sky*=mix(vec3(.72,.86,.90),vec3(1.),hazeAmount);
    vec3 mountains=mix(ink,vec3(.62,.665,.584),pow(ridge,.86));
    float fog=.12+.27*hazeAmount+.24*wash+.36*(1.-smoothstep(40.,240.,p.y));
    mountains=mix(mountains,paper,clamp(fog,0.,.92));
    color=mix(mountains,sky,smoothstep(.78,.97,ridge));
    color+=wash*.048;
    vec4 courts=texture2D(courtMap,uv);
    color=mix(color,mix(courts.rgb,paper,.24*hazeAmount),courts.a);
    color=mix(color,paper,.10*wash);
  }
  color*=1.+grain*.23;
  color=mix(color,color*vec3(.72,.44,.45)+vec3(.12,.042,.025),dusk);
  color+=vec3(.29,.093,.012)*scattered;
  gl_FragColor=vec4(color,alpha);
  #include <colorspace_fragment>
}`;

export const towerVertex = /* glsl */`
uniform float baseHeight;
varying vec3 vLocal, vNormal;
varying float vTone;
void main(){
  vTone=color.r;
  vLocal=position+vec3(0.,baseHeight,0.);
  vNormal=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

export const towerFragment = /* glsl */`
uniform sampler2D paperMap;
uniform float heat, haze, night, lanterns;
varying vec3 vLocal, vNormal;
varying float vTone;
${noise}
void main(){
  // Use object coordinates for dry brush texture so pigment travels with the tower.
  vec2 p=vec2(vLocal.x+vLocal.z,vLocal.y);
  float grain=texture2D(paperMap,p/173.).r-.55;
  float wash=fbm(p*vec2(.067,.022));
  vec3 n=normalize(vNormal);
  float key=dot(n,normalize(vec3(-.68,.65,.88)));
  float value=vTone*mix(.38,1.,smoothstep(-.15,.85,key));
  vec2 brick=p/vec2(6.,1.85);
  // Measure the pixel footprint before staggering rows. A quarter-pixel
  // camera movement must not switch a whole pixel between stone and mortar.
  vec2 footprint=max(fwidth(brick),vec2(.0001));
  brick.x+=.5*mod(floor(brick.y),2.);
  vec2 distanceToJoint=abs(fract(brick+.5)-.5);
  vec2 halfPixel=footprint*.5;
  vec2 coverage=clamp(.05-distanceToJoint+halfPixel,vec2(0.),footprint)
               -clamp(-.05-distanceToJoint+halfPixel,vec2(0.),footprint);
  coverage/=footprint;
  float mortar=1.-(1.-coverage.x)*(1.-coverage.y);
  // Resolve to the average pigment well before a course reaches two pixels.
  float detail=1.-smoothstep(.15,.40,max(footprint.x,footprint.y));
  float wear=noise2(floor(brick)+vec2(47.,19.));
  float brickTone=mix(-.0437,.14*(wear-.5)-.23*mortar,detail);
  value*=.78+.38*wash+grain*.23+brickTone;
  value*=1.-.08*exp(-vLocal.y/33.)*noise2(p*.18);
  vec3 ink=vec3(.005,.014,.017);
  vec3 pigment=mix(vec3(.17,.21,.19),vec3(.78,.592,.36),smoothstep(.18,.72,value));
  vec3 color=mix(ink,pigment,clamp(value,0.,1.));
  // Cold light from the Earth on the shaded face, sunlight on the brickwork.
  float side=max(0.,dot(n,normalize(vec3(.9,.4,-.3))));
  color=mix(color,color*vec3(1.45,1.18,.92)+side*vec3(.07,.12,.19)*vTone,night);
  float lit=smoothstep(0.,.16,lanterns-vLocal.y/465.);
  color+=vec3(1.38,.53,.085)*lit*(1.-smoothstep(.02,.10,vTone));
  color+=vec3(.16,.045,.006)*heat*exp(-max(0.,vLocal.y)/36.);
  gl_FragColor=vec4(mix(color,vec3(.78,.72,.6),haze),1.);
  #include <colorspace_fragment>
}`;

export const basicVertex = /* glsl */`
varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
// 局部蒸汽先聚拢，再随压力向两侧展开，中心逐渐露出塔体。
export const airFragment = /* glsl */`
uniform float time, power;
varying vec2 vUv;
${noise}
void main(){
  vec2 p=(vUv-.5)*vec2(1.3,1.);
  float age=max(0.,time);
  float front=.10+min(age,8.)*.068;
  float width=.10+age*.012;
  float lobes=exp(-pow((abs(p.x)-front)/width,2.)-pow((p.y+.04-age*.015)/.34,2.));
  float center=exp(-pow(p.x/.18,2.)-pow((p.y+.03)/.43,2.))*(1.-smoothstep(1.2,4.5,age));
  float turbulent=fbm(vec2(p.x*8.-sign(p.x)*age*.85,p.y*7.-age*.25));
  float radius=length(vec2(p.x,(p.y+.30)*1.25));
  float ring=exp(-pow((radius-.12-age*.16)/.026,2.))*exp(-age*.7);
  float edge=(1.-smoothstep(.44,.64,abs(p.x)))*(1.-smoothstep(.36,.50,abs(p.y)));
  float alpha=(lobes*.46+center*.50+ring*.20)*(.45+.65*turbulent)*edge*power;
  vec3 color=mix(vec3(.77,.81,.84),vec3(.92,.83,.69),ring*.5);
  gl_FragColor=vec4(color,alpha);
  #include <colorspace_fragment>
}`;
export const flameFragment = /* glsl */`
uniform float time, power, seed;
varying vec2 vUv;
${noise}
void main(){
  float y=vUv.y;
  float n=fbm(vec2(vUv.x*12.+seed,y*10.+time*9.));
  float bend=sin(y*12.-time*18.+seed)*.018*(1.-y);
  float width=(.065+.30*sin(pow(y,.7)*3.14159))*(.68+.45*n);
  float x=abs(vUv.x-.5+bend);
  float body=1.-smoothstep(width*.5,width,x);
  float edge=smoothstep(0.,.22,y)*(1.-smoothstep(.96,1.,y));
  float core=exp(-pow(x/max(.015,width*.22),2.))*pow(y,.45);
  vec3 color=mix(vec3(.95,.18,.012),vec3(1.55,1.30,.85),core);
  float diamonds=pow(max(0.,cos(y*51.-time*2.)),7.)*exp(-pow(x/.08,2.));
  color+=vec3(.65,.55,.35)*diamonds;
  float bands=.65+.35*n;
  float fine=step(1.,seed);
  gl_FragColor=vec4(color*bands,body*edge*power*mix(.67,.48,fine));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export const glowFragment = /* glsl */`
uniform float power;
varying vec2 vUv;
void main(){
  float d=length((vUv-.5)*2.);
  float a=exp(-d*d*5.)*power*.27;
  gl_FragColor=vec4(1.,.35,.065,a);
  #include <colorspace_fragment>
}`;
export const smokeVertex = /* glsl */`
attribute vec4 seed;
uniform float time, lift, density, spatial;
varying vec2 vUv;
varying float vAge, vHot, vOpacity;
void main(){
  vUv=uv;
  float birth=seed.x*6.5;
  float elapsed=time-birth;
  float age=mod(max(elapsed,0.),7.5);
  float cycle=floor(max(elapsed,0.)/7.5);
  float alive=step(0.,elapsed)*(1.-step(13.,birth+cycle*7.5));
  float direction=seed.y>.5?1.:-1.;
  float radius=12.+age*27.;
  vec3 p=position;
  p.xy*=radius;
  p.x+=34.+direction*(age*(36.+seed.z*35.)+seed.w*60.);
  p.y+=36.+age*(9.+seed.w*12.)+sin(seed.x*30.+age)*9.;
  p.z=100.+seed.z*20.;
  vAge=age;vHot=exp(-age*1.5);vOpacity=alive*sin(age/7.5*3.14159)*density;
  if(spatial>.5){
    float angle=seed.y*6.2831853;
    vec3 center=vec3(34.,-98.+age*14.,20.)+vec3(cos(angle),0.,sin(angle))*(59.+age*48.);
    vec4 eye=modelViewMatrix*vec4(center,1.);
    eye.xy+=position.xy*radius;
    gl_Position=projectionMatrix*eye;
  }else gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
export const smokeFragment = /* glsl */`
uniform float time;
varying vec2 vUv;
varying float vAge, vHot, vOpacity;
${noise}
void main(){
  float d=length((vUv-.5)*2.);
  float n=fbm(vUv*7.+vec2(vAge*.25,time*.05));
  float a=(1.-smoothstep(.2,.98,d+(n-.5)*.6))*.48*vOpacity;
  vec3 dust=mix(vec3(.055,.089,.091),vec3(.56,.58,.504),n);
  vec3 color=mix(dust,vec3(.82,.38,.10),vHot*.65);
  gl_FragColor=vec4(color,a);
  #include <colorspace_fragment>
}`;
