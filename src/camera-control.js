import { SCROLL } from './calibration.js';
import { LIFTOFF_TIME } from './flight.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// One camera state shared by the flight animation, zoom control and direct manipulation.
export class CameraControl {
  mode = 'auto';
  zoom = 1;
  center = { x: 0, y: 0 };
  pose = { x: 0, y: 0, zoom: 1, mode: 'auto' };
  view = { width: SCROLL.width, height: SCROLL.height };

  sample(automatic, view, relative = false) {
    this.view = view;
    if (this.mode === 'auto') {
      this.pose = { ...automatic, zoom: clamp(automatic.zoom, 1, 5), mode: 'auto' };
    } else {
      const bounds = relative ? view : SCROLL;
      const dx = Math.max(0, (bounds.width - view.width / this.zoom) / 2);
      const dy = Math.max(0, (bounds.height - view.height / this.zoom) / 2);
      this.center.x = clamp(this.center.x, -dx, dx);
      this.center.y = clamp(this.center.y, -dy, dy);
      this.pose = { ...this.center, zoom: this.zoom, mode: 'manual' };
    }
    return this.pose;
  }

  setZoom(value) {
    if (!Number.isFinite(value)) return;
    if (this.mode === 'auto') this.center = { x: this.pose.x, y: this.pose.y };
    this.mode = 'manual';
    this.zoom = clamp(value, 1, 5);
  }

  zoomAt(zoom, x, y) {
    this.setZoom(zoom);
    const delta = 1 / this.pose.zoom - 1 / this.zoom;
    this.center.x += (x-.5) * this.view.width * delta;
    this.center.y -= (y-.5) * this.view.height * delta;
  }

  // Deltas are fractions of the viewport, so mouse/touch feel the same at any size.
  pan(dx, dy) {
    if (this.pose.zoom <= 1 || !Number.isFinite(dx) || !Number.isFinite(dy)) return false;
    if (this.mode === 'auto') this.setZoom(this.pose.zoom);
    this.center.x -= dx * this.view.width / this.zoom;
    this.center.y += dy * this.view.height / this.zoom;
    return true;
  }

  useAuto() { this.mode = 'auto'; }
}

// Physical camera IDs stay fixed. The set of usable angles follows the vehicle.
export const FEEDS = ['director', 'ground', 'chase', 'satellite', 'lunar'];

export function cameraView(feed, frame) {
  switch (feed) {
    case 'director': return 'director';
    case 'ground': return frame.space ? null : 'ground';
    case 'chase': return frame.time < LIFTOFF_TIME || frame.landed ? 'closeup' : 'chase';
    case 'satellite': return frame.lunar ? 'overhead' : frame.space ? 'satellite' : null;
    case 'lunar': return frame.lunar ? 'lunar' : null;
    default: return null;
  }
}

export function directorFeed(frame) {
  if (frame.lunar) return 'lunar';
  if (frame.space) return 'satellite';
  return frame.time >= 24 ? 'chase' : 'ground';
}
