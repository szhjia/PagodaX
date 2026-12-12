import * as THREE from 'three';

// Relative proportions traced from the two Mustafin views in SOURCES.md.
// Dimensions are scene units, not a survey. The first two tiers are partly
// hidden in the frontal view; use the oblique view for their spacing.
export const TIERS = [
  // width, rise, cornice height, bays per side, opening radius
  [158,59,16,9,7.4], [147,54,16,9,6.9], [134,51,16,7,6.5],
  [120,48,16,7,6.2], [106,44,15,7,5.8], [92,40,14,5,5.4], [78,36,13,5,5],
];

// Batch each tier, including all four facades, in a single indexed mesh.
// A local face is drawn left to right, with positive z pointing outwards.
class Masonry {
  positions = [];
  colors = [];
  indices = [];
  face = 0;

  patch(points, value, triangles=[0,1,2,0,2,3]) {
    const start=this.positions.length/3;
    const cos=[1,0,-1,0][this.face], sin=[0,1,0,-1][this.face];
    for(const [x,y,z] of points) {
      this.positions.push(x*cos+z*sin,y,z*cos-x*sin);
      this.colors.push(value,value,value);
    }
    for(const i of triangles) this.indices.push(start+i);
  }

  // Square courses are joined at mitred corners and follow the roof slope.
  course(y0,r0,y1,r1,tone) {
    this.patch([[-r0,y0,r0],[r0,y0,r0],[r1,y1,r1],[-r1,y1,r1]],tone);
  }

  block(x,y,z,w,h,depth,tone) {
    const l=x-w/2,r=x+w/2,t=y+h,f=z+depth;
    this.patch([[l,y,f],[r,y,f],[r,t,f],[l,t,f]],tone);
    this.patch([[l,y,z],[l,y,f],[l,t,f],[l,t,z]],tone*.72);
    this.patch([[r,y,f],[r,y,z],[r,t,z],[r,t,f]],tone*.68);
    this.patch([[l,t,f],[r,t,f],[r,t,z],[l,t,z]],tone*1.1);
    this.patch([[l,y,z],[r,y,z],[r,y,f],[l,y,f]],tone*.44);
  }

  geometry() {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}

function facade(builder,half,h,bays,radius) {
  const wall=y=>half-1.25*y/h;
  const spring=h*.45;
  const opening=[new THREE.Vector2(-radius,.65)];
  for(let i=0;i<=20;i++) {
    const a=Math.PI*(1-i/20);
    opening.push(new THREE.Vector2(radius*Math.cos(a),spring+radius*Math.sin(a)));
  }
  opening.push(new THREE.Vector2(radius,.65));
  const outline=[[-half,0],[half,0],[wall(h),h],[-wall(h),h]].map(([x,y])=>new THREE.Vector2(x,y));
  const outer=THREE.ShapeUtils.triangulateShape(outline,[opening]).flat();
  const project=({x,y},depth=0)=>[x,y,wall(y)+depth];
  builder.patch([...outline,...opening].map(v=>project(v)),.78,outer);
  builder.patch(opening.map(v=>project(v,-6)),.015,THREE.ShapeUtils.triangulateShape(opening,[]).flat());
  for(let i=0;i<opening.length;i++) {
    const a=opening[i], b=opening[(i+1)%opening.length];
    builder.patch([project(a),project(a,-6),project(b,-6),project(b)],.22);
    if(i===opening.length-1) continue;
    const trim=v=>[v.x*(1+1.45/radius),v.y+Math.max(0,v.y-spring)*1.45/radius,wall(v.y)+.35];
    builder.patch([project(a,.35),project(b,.35),trim(b),trim(a)],i%2?.60:.70);
  }
  // Timber balustrade inside the arch and a recessed transom.
  builder.block(0,spring-.65,half-5,radius*1.96,.8,1,.44);
  builder.block(0,spring*.72,half-3,radius*2,.9,1,.49);
  for(let j=-3;j<=3;j++) builder.block(j*radius/3.55,.7,half-3,.58,spring*.72,1,.38);
  // Stone voussoirs, a recessed wooden lattice and layered sill. Even the
  // rear arch has a finished interior when looking obliquely under an eave.
  for(let j=-2;j<=2;j++){
    const x=j*radius*.325;
    const height=Math.sqrt(radius**2-x*x)-.8;
    builder.block(x,spring,half-4,.43,height,.7,.32);
  }
  builder.block(0,1,half-.7,radius*2.5,1.1,2,.67);
  builder.block(0,spring+radius+1,wall(spring+radius),2.1,1.9,1.4,.79);
  for(let j=0;j<10;j++){
    const u=Math.PI*j/10+.012, v=u+Math.PI/10-.024;
    const stone=(r,a)=>[r*Math.cos(a),spring+r*Math.sin(a),wall(spring+r*Math.sin(a))+.56];
    builder.patch([stone(radius,u),stone(radius+1.39,u),stone(radius+1.39,v),stone(radius,v)],.55+.13*(j%3));
  }
  const span=(half-2)*2/bays;
  for(let j=0;j<=bays;j++) {
    const x=(j-bays/2)*span;
    builder.block(x,0,half-1.6,2.2,h-2,2.1,.89);
    builder.block(x,h-2.6,half-1.6,3.5,1.6,2.2,.63);
    builder.block(x,h-1,half-1.6,5,1,2.4,.84);
  }
  builder.course(0,half+.55,1.3,half+.5,.56);
  builder.course(1.3,half+.5,1.9,wall(1.9),.89);
  builder.course(h-1,half-.4,h,half-.4,.48);
}

export function storeyGeometry(level) {
  const [width,rise,eave,bays,radius]=TIERS[level];
  const half=width/2,h=rise-eave,top=(TIERS[level+1]?.[0] ?? 70)/2;
  const builder=new Masonry();
  for(;builder.face<4;builder.face++) {
    facade(builder,half,h,bays,radius);
    const steps=[[0,-.4],[.05,.1],[.11,.1],[.13,1.1],[.21,1.1],[.26,1.7],
      [.32,1.7],[.38,2.7],[.46,2.7],[.5,3.6],[.56,3.6],[.62,4.6],
      [.66,5.5],[.74,5.5],[.78,5.9],[1,top-half]];
    for(let i=1;i<steps.length;i++) {
      const [a,x]=steps[i-1], [b,y]=steps[i];
      builder.course(h+a*eave,half+x,h+b*eave,half+y,i===15?.42:i%2?.24:.38);
    }
    // Alternating projecting bricks form two narrow dentil bands.
    for(const [fraction,offset] of [[.14,1],[.38,2.5]]) {
      const n=Math.round(width/3.4);
      for(let j=0;j<n;j++) builder.block((j-(n-1)/2)*width/n,h+fraction*eave,half+offset,1.65,1.22,.9,.61);
    }
  }
  builder.face=0;
  builder.patch([[-half,0,-half],[half,0,-half],[half,0,half],[-half,0,half]],.16);
  return builder.geometry();
}

export function crownGeometry() {
  const builder=new Masonry();
  const profile=[[0,35],[3,25],[6,18],[10,13],[16,10],[21,7],[24,5]];
  for(;builder.face<4;builder.face++) {
    for(let i=1;i<profile.length;i++) {
      const [y0,r0]=profile[i-1],[y1,r1]=profile[i];
      builder.course(y0,r0,y1,r1,.49);
      for(let k=-8;k<=8;k++){
        const x=k/8;
        builder.patch([[x*r0-.34,y0,r0+.35],[x*r0+.34,y0,r0+.35],
          [x*r1+.22,y1,r1+.35],[x*r1-.22,y1,r1+.35]],k%8===0?.78:.36);
      }
    }
  }
  return builder.geometry();
}

export function finialGeometry() {
  const section=[[0,0],[5,0],[6,1],[6,2],[5,3],[6.6,5],[7,8],[6.6,11],[5,13],
    [4,14],[5.8,15],[5.8,17],[4,18],[5.5,19],[5.6,21],[3.5,24],[1.4,28],
    [.55,29],[.35,43],[0,44]];
  const geometry=new THREE.LatheGeometry(section.map(p=>new THREE.Vector2(...p)),32);
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count*3).fill(.52),3));
  return geometry;
}
