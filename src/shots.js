import * as THREE from 'three';
import { smooth, ORBIT_TIME, TRANSFER_TIME, DESCENT_TIME, TOUCHDOWN_TIME } from './flight.js';

// Height is the vertical field at the subject, in model units.
// x and y are offsets from frame centre, measured in fractions of the shot.
function blend(from, to, amount) {
  if (amount === 0) return from;
  if (amount === 1) return to;
  const shot = {};
  for (const key of Object.keys(from)) shot[key] = THREE.MathUtils.lerp(from[key], to[key], amount);
  return shot;
}

function landingShot(frame, feed, satellitePinned) {
  const t = frame.time;
  const descent = smooth(DESCENT_TIME, TOUCHDOWN_TIME, t);
  const wide = smooth(TOUCHDOWN_TIME, TOUCHDOWN_TIME + 6, t);
  if (feed === 'chase') {
    return { height: 805, yaw: -.83 + descent * .22, pitch: .48 - descent * .27,
      x: -.12, y: .045, roll: 0 };
  }
  const lunar = { height: 1670 - 827 * descent + wide * 230, yaw: .29 - descent * .37 - wide * .12,
    pitch: .036 - .052 * descent, x: .082 - wide * .068, y: .17 - .105 * descent - wide * .052, roll: 0 };
  // A pinned satellite peels away early so it already has a distinct angle
  // when the lunar camera becomes available at the start of descent.
  if (!satellitePinned || !frame.overhead) return lunar;
  return blend(lunar, { height: 1890 - descent * 650, yaw: .7 + descent * .75, pitch: 1.02,
    x: 0, y: .08, roll: 0 }, frame.overhead);
}

function flightShot(frame, feed) {
  const t = frame.time;
  if(frame.returning) {
    const depart=smooth(84,92,t), entry=smooth(99,110,t), bank=smooth(89,96,t);
    const near=feed==='chase';
    return {height:(near?806:1160)+132*depart-155*entry,
      yaw:(near?-.61:-.2)+.79*depart-.68*entry,pitch:.19-.42*bank+.48*entry,
      x:(near?-.08:.14)*(1-entry),y:.045,roll:1.13*bank*(1-smooth(99,110,t))};
  }
  const orbit = smooth(ORBIT_TIME, TRANSFER_TIME, t);
  const coast = smooth(TRANSFER_TIME, DESCENT_TIME, t);
  const roll = -.34 * smooth(41, 51, t) - .78 * smooth(51, 56, t) + 1.12 * smooth(58.2, 62, t);
  if (feed === 'satellite' || feed === 'lunar') {
    return { height: 910 + orbit * 155 + coast * 270, yaw: -.18 + orbit * .53 - coast * .48,
      pitch: -.06 + orbit * .23, x: .185 - .065 * orbit - .285 * coast, y: .012 + .06 * orbit - .097 * coast, roll };
  }
  if (frame.space) {
    return { height: 738 + 110 * orbit, yaw: -.53 + orbit * .49, pitch: .32 - coast * .47,
      x: -.092, y: .025, roll };
  }
  const climb = smooth(17, 40, t);
  return { height: 934 - 230 * Math.sin(climb * Math.PI) + climb * 190, yaw: -.43 + climb * .95,
    pitch: -.19 + climb * .44, x: -.055 * Math.sin(climb * Math.PI), y: .086, roll };
}

export function positionShot(camera, pivot, frame, feed, aspect, pose, view, satellitePinned) {
  // Interpolate the lens and orbit about one subject. No duplicate tower or
  // frame history, even when the user scrubs backwards through the approach.
  const departure = frame.approach < 1 && flightShot(frame, feed);
  const arrival = frame.approach > 0 && landingShot(frame, feed, satellitePinned);
  const shot = blend(departure, arrival, frame.approach);
  const height = shot.height / Math.min(1, aspect * 1.32);
  const radius = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  camera.position.setFromSphericalCoords(radius, Math.PI / 2 - shot.pitch, shot.yaw).add(pivot.position);
  camera.lookAt(pivot.position);
  camera.zoom = pose.zoom;
  camera.setViewOffset(aspect, 1,
    aspect * (pose.x / view.width - shot.x) * pose.zoom,
    (shot.y - pose.y / view.height) * pose.zoom, aspect, 1);
  camera.updateMatrixWorld();
  pivot.rotation.z = shot.roll;
}
