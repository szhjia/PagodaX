import * as THREE from 'three';

// A single cut-paper flock behind the tower. The shoulder and wrist move
// on slightly different beats, evaluated from mission time for scrubbing.
export function createGeese() {
  const formation = [
    [-278,375,1.1],[-327,396,.9],[-379,405,.68],[-423,429,.56],
    [-322,347,.81],[-368,336,.62],[-396,317,.48],
  ];
  const wing = [[0,0],[4,6],[11,9],[17,8],[25,10],[20,6],[13,5],[9,5],[3,-1],[0,-3]];
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(new Float32Array(formation.length*wing.length*6),3);
  geometry.setAttribute('position',positions);
  const triangles = THREE.ShapeUtils.triangulateShape(wing.map(([x,y])=>new THREE.Vector2(x,y)),[]).flat();
  const indices = [];
  for(let i=0;i<formation.length*2;i++) {
    for(const index of triangles) indices.push(i*wing.length+index);
  }
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    color: '#302924', transparent:true, depthWrite:false, side:THREE.DoubleSide,
  }));
  mesh.material.forceSinglePass=true;
  mesh.name='wild-geese';
  mesh.frustumCulled=false;
  mesh.renderOrder=3;
  function update(age, ink) {
    mesh.visible=ink>0;
    mesh.material.opacity=.87*ink;
    if(!mesh.visible) return;
    mesh.position.set(age*47,age*13,-160);
    let vertex=0;
    for(const [x,y,scale] of formation) {
      const beat=age*4.5+x;
      for(const sign of [-1,1]) {
        for(const [u,v] of wing) {
          const flap=Math.sin(beat-u*.038)*u*.54;
          positions.setXYZ(vertex++,x+scale*u*sign,y+scale*(v+flap+sign*u*.12),-u*.3);
        }
      }
    }
    positions.needsUpdate=true;
  }
  return {mesh,update};
}
