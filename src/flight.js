import { TOWER } from './calibration.js';

export const IGNITION_TIME = 6;
export const LIFTOFF_TIME = 12;
export const TRACKING_DURATION = 30;
export const TRACKING_END = LIFTOFF_TIME + TRACKING_DURATION;
export const ORBIT_TIME = TRACKING_END + 6;
export const TRANSFER_TIME = 55;
export const DESCENT_TIME = 62;
export const TOUCHDOWN_TIME = 72;
export const DURATION = TOUCHDOWN_TIME + 6;
const SURFACE_DISTANCE = 376_292_000; // Approximate Earth-to-Moon surface gap in metres.
const ORBIT_HIGH = 340_000;
const LANDING_DECELERATION = 2.2;
const DESCENT_HEIGHT = .5 * LANDING_DECELERATION * (TOUCHDOWN_TIME - DESCENT_TIME) ** 2;

// Ascent and the final descent play in real time. The transfer is compressed.
export const ASCENT = { gravity: 9.81, initialThrust: 15.2, fuelRate: .006, propellantFraction: .30 };
export const PHASES = [
  { start: 0, key: 'COUNTDOWN', tick: 'countdown' },
  { start: IGNITION_TIME, key: 'IGNITION', tick: 'ignition' },
  { start: LIFTOFF_TIME, key: 'LIFTOFF', tick: 'liftoff' },
  { start: 24, key: 'CLOUD_BREAK', tick: 'cloud' },
  { start: 32, key: 'UPPER_ASCENT', tick: 'ascent' },
  { start: TRACKING_END, key: 'BEYOND', tick: 'beyond' },
  { start: ORBIT_TIME, key: 'ORBIT', tick: 'orbit' },
  { start: TRANSFER_TIME, key: 'TRANSFER', tick: 'transfer' },
  { start: DESCENT_TIME, key: 'DESCENT', tick: 'descent' },
  { start: TOUCHDOWN_TIME, key: 'LANDED', tick: 'landed' },
];

export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export function smooth(a, b, value) {
  const v = clamp((value - a) / (b - a));
  return v * v * (3 - 2 * v);
}

function ascent(elapsed) {
  const { gravity, initialThrust, fuelRate } = ASCENT;
  const burned = fuelRate * elapsed;
  const logMassRatio = -Math.log1p(-burned);
  const speed = initialThrust / fuelRate * logMassRatio - gravity * elapsed;
  const altitude = initialThrust / fuelRate ** 2 * (burned - (1 - burned) * logMassRatio) - .5 * gravity * elapsed ** 2;
  return { altitude, speed, acceleration: initialThrust / (1 - burned) - gravity };
}

// Distances in metres, speed in m/s. During transfer the reference changes
// at the midpoint. The last 110 m play in real time at constant deceleration.
function navigation(time, transfer) {
  if (time < LIFTOFF_TIME) return { altitude: 0, speed: 0, acceleration: 0 };
  if (time < ORBIT_TIME) return ascent(time - LIFTOFF_TIME);
  if (time < DESCENT_TIME) {
    const orbit = smooth(ORBIT_TIME, TRANSFER_TIME, time);
    const distance = SURFACE_DISTANCE - ORBIT_HIGH - DESCENT_HEIGHT;
    const earth = ORBIT_HIGH - (1 - orbit) * 20000 + transfer * distance;
    const moon = DESCENT_HEIGHT + (1 - transfer) * distance;
    const speed = 7720 + 3200 * smooth(TRANSFER_TIME, TRANSFER_TIME + 1, time) - 10898 * transfer;
    return { altitude: Math.min(earth, moon), moonRelative: moon <= earth, speed, acceleration: 0 };
  }
  const remaining = Math.max(0, TOUCHDOWN_TIME - time);
  return { altitude: .5 * LANDING_DECELERATION * remaining ** 2, speed: LANDING_DECELERATION * remaining,
    acceleration: remaining > 0 ? -LANDING_DECELERATION : 0, moonRelative: true };
}

// All animation, including landing and the final hold, is seekable.
export function sampleFlight(input) {
  const time = clamp(Number.isFinite(input) ? input : 0, 0, DURATION);
  const stage = PHASES.findLast((p) => time >= p.start);
  const elapsed = Math.max(0, time - LIFTOFF_TIME);
  const transfer = smooth(TRANSFER_TIME, DESCENT_TIME, time);
  const space = time >= ORBIT_TIME, lunar = time >= DESCENT_TIME, landed = time >= TOUCHDOWN_TIME;
  const { altitude, speed, acceleration, moonRelative = false } = navigation(time, transfer);
  const { fuelRate, propellantFraction } = ASCENT;
  const initialPropellant = propellantFraction * (1 + fuelRate * (LIFTOFF_TIME - IGNITION_TIME));
  const ascentFuel = fuelRate * Math.max(0, Math.min(time, ORBIT_TIME) - IGNITION_TIME);
  const propellantUsed = clamp(ascentFuel / initialPropellant + .055 * smooth(TRANSFER_TIME, TRANSFER_TIME + 3, time)
    + .10 * smooth(DESCENT_TIME - 1, TOUCHDOWN_TIME, time));
  // In orbit the world origin travels with the vehicle to preserve GPU precision.
  const lift = space && !lunar ? 0 : altitude * (TOWER.height / 64);
  const launch = smooth(IGNITION_TIME, IGNITION_TIME + 3, time) * (1 - smooth(ORBIT_TIME - 5, ORBIT_TIME, time));
  const burn = .9 * smooth(55, 55.6, time) * (1 - smooth(57, 58, time));
  const braking = smooth(61, 62, time) * (.73 - .42 * smooth(63, 71, time)) * (1 - smooth(71.4, TOUCHDOWN_TIME, time));
  const flame = launch + burn + braking;
  const padClearance = smooth(IGNITION_TIME + .2, LIFTOFF_TIME - 1, time);
  const focus = smooth(IGNITION_TIME, IGNITION_TIME + 4, time) * (1 - smooth(LIFTOFF_TIME, LIFTOFF_TIME + 4, time));
  return {
    time, phase: stage.key, space, lunar, landed, transfer, moonRelative,
    complete: time === DURATION,
    haze: 1 - smooth(LIFTOFF_TIME, LIFTOFF_TIME + 18, time),
    padClearance,
    airPressure: smooth(IGNITION_TIME, IGNITION_TIME + 1, time) * (1 - smooth(LIFTOFF_TIME, LIFTOFF_TIME + 5, time)),
    trackingRetraction: smooth(ORBIT_TIME - 4.5, ORBIT_TIME - .5, time),
    flame,
    flightSeconds: Math.min(TRACKING_DURATION, elapsed),
    cloudClearance: space ? 1 : smooth(350, 1600, altitude),
    lift, altitude, speed, acceleration, propellantUsed,
    propellantRemaining: 1 - propellantUsed,
    cameraY: 0, focus, zoom: 1 + .38 * focus,
    shake: flame * (1 - smooth(LIFTOFF_TIME, LIFTOFF_TIME + 6, time)),
    // The field of view and the curved horizon ease through the feed handoff.
    // Resolve the local terrain only after entering the lunar coordinate frame.
    approach: smooth(DESCENT_TIME - 3, DESCENT_TIME + 3, time),
    surfaceDetail: smooth(DESCENT_TIME, DESCENT_TIME + 2.25, time),
    overhead: .5 * (smooth(DESCENT_TIME - 2.5, DESCENT_TIME, time)
      + smooth(DESCENT_TIME, DESCENT_TIME + 3, time)),
    gear: smooth(DESCENT_TIME, DESCENT_TIME + 3.5, time),
    dust: smooth(66, 71.5, time) * (1 - smooth(72, 75, time)),
    ending: smooth(DURATION - 3, DURATION, time),
  };
}

export function formatTelemetry(frame) {
  const distant = frame.space && frame.altitude >= 1000;
  return {
    altitude: distant ? String(Math.round(frame.altitude / 1000)) : String(Math.round(frame.altitude)).padStart(3, '0'),
    speed: distant ? (frame.speed / 1000).toFixed(2) : frame.speed.toFixed(1),
    distanceUnit: distant ? 'unit.km' : 'unit.m',
    speedUnit: distant ? 'unit.kms' : 'unit.speed',
  };
}

export function formatDuration(seconds) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)].map(n => String(n).padStart(2, '0')).join(':');
}

export function formatMissionTime(time) {
  return `T${time < IGNITION_TIME ? '−' : '+'}${formatDuration(Math.abs(time - IGNITION_TIME))}`;
}

export class MissionClock {
  time = 0;
  playing = false;
  play() { if (this.time >= DURATION) this.time = 0; this.playing = true; }
  pause() { this.playing = false; }
  seek(value) {
    this.time = clamp(Number.isFinite(value) ? value : 0, 0, DURATION);
    if (this.time === DURATION) this.playing = false;
  }
  reset() { this.time = 0; this.playing = true; }
  tick(delta, hidden = false) {
    if (this.playing && !hidden && Number.isFinite(delta) && delta > 0) this.seek(this.time + delta);
    return sampleFlight(this.time);
  }
}
