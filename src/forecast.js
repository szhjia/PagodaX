import { HOME_TIME, IGNITION_TIME, ORBIT_TIME, TRANSFER_TIME, DESCENT_TIME, TOUCHDOWN_TIME, clamp, smooth, sampleFlight } from './flight.js';

// The parking orbit is the first destination. The cut at insertion advances
// the nine-minute flight plan to the start of the satellite pass.
export const ORBIT_PLAN = Object.freeze({ earthRadiusKm: 6371, earthMu: 398600.435507, perigeeKm: 320, apogeeKm: 340, inclinationDeg: 53, insertionAfterIgnition: 540 });
const a=ORBIT_PLAN.earthRadiusKm+(ORBIT_PLAN.perigeeKm+ORBIT_PLAN.apogeeKm)/2;
const e=(ORBIT_PLAN.apogeeKm-ORBIT_PLAN.perigeeKm)/(2*a);
export const ORBIT_PERIOD_SECONDS=2*Math.PI*Math.sqrt(a**3/ORBIT_PLAN.earthMu);
export function sampleForecast(time, returnLeg=false) {
  const {altitude,space:offWorld,returning,time:at}=sampleFlight(time,returnLeg);
  const space=offWorld||returning;
  const elapsed=space ? ORBIT_PLAN.insertionAfterIgnition : Math.max(0,at-IGNITION_TIME);
  const remaining=space ? Math.max(0,(returning?HOME_TIME:TOUCHDOWN_TIME)-at) : ORBIT_PLAN.insertionAfterIgnition-elapsed;
  // Expand the first 5km of ascent in the schematic, while keeping the remaining
  // transfer dashed and the 9-minute insertion clock independent of the diagram scale.
  const ascentProgress=space ? 1 : .7*Math.sqrt(clamp(altitude/5000));
  return { remaining, altitude, ascentProgress, progress:clamp(elapsed/ORBIT_PLAN.insertionAfterIgnition), periodMinutes:ORBIT_PERIOD_SECONDS/60, perigeeKm:ORBIT_PLAN.perigeeKm, apogeeKm:ORBIT_PLAN.apogeeKm, inclinationDeg:ORBIT_PLAN.inclinationDeg };
}

export function moonRoute(frame) {
  // Split the quadratic at the current position so only the unflown leg is dashed.
  // Give parking orbit and the final approach a short, visible part of the arc.
  const t=frame.returning ? 1-(.06*smooth(81,90,frame.time)+.88*frame.transfer+.06*smooth(102,120,frame.time)) : .06 * smooth(ORBIT_TIME, TRANSFER_TIME, frame.time) + .88 * frame.transfer
    + .06 * smooth(DESCENT_TIME, TOUCHDOWN_TIME, frame.time);
  const cx=16+42*t, cy=13-17*t;
  const x=cx*(1-t)+(58+44*t)*t, y=cy*(1-t)+(-4+16*t)*t;
  if (frame.returning) return {x,y,path:`M102 12 Q${58+44*t} ${-4+16*t} ${x} ${y}`};
  return { x, y, path:`M16 13 Q${cx} ${cy} ${x} ${y}` };
}
export function formatInsertion(seconds) {
  const whole=Math.ceil(Math.max(0,seconds));
  return String(Math.floor(whole/60)).padStart(2,'0')+':'+String(whole%60).padStart(2,'0');
}
// Inclined Kepler ellipse projected into a compact instrument schematic.
// The Earth is a symbol: altitude separation is expanded for legibility at 32px high.
export function orbitPoint(angle) {
  const i=ORBIT_PLAN.inclinationDeg*Math.PI/180, node=-25*Math.PI/180;
  const r=(1-e*e)/(1+e*Math.cos(angle));
  const x=r*(Math.cos(node)*Math.cos(angle)-Math.sin(node)*Math.sin(angle)*Math.cos(i));
  const z=r*Math.sin(angle)*Math.sin(i);
  const depth=r*(Math.sin(node)*Math.cos(angle)+Math.cos(node)*Math.sin(angle)*Math.cos(i));
  return {x:60+44*x,y:16-13*z,depth};
}
export function orbitPath(front) {
  let path='',drawing=false;
  for(let n=0;n<=180;n++) {
    const p=orbitPoint(n*Math.PI/90);
    if((p.depth>=0)===front) {
      path+=(drawing?'L':'M')+p.x.toFixed(2)+','+p.y.toFixed(2);drawing=true;
    } else drawing=false;
  }
  return path;
}
export function transferPoint(progress) {
  const t=clamp(progress),u=1-t,end=orbitPoint(.5);
  return {x:u**3*60+3*u*u*t*67+3*u*t*t*82+t**3*end.x,y:u**3*7+3*u*u*t*1+3*u*t*t*0+t**3*end.y};
}

export function flownTransferPath(progress) {
  const t=clamp(progress),p0={x:60,y:7},p1={x:67,y:1},p2={x:82,y:0},p3=orbitPoint(.5);
  const mix=(a,b)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  const a=mix(p0,p1),b=mix(p1,p2),c=mix(p2,p3),d=mix(a,b),end=transferPoint(t);
  return `M60,7C${a.x},${a.y} ${d.x},${d.y} ${end.x},${end.y}`;
}
