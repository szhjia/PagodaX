import { SCROLL } from './calibration.js';


export const SITES = {
  earth:{latitude:34.22*Math.PI/180,longitude:108.96*Math.PI/180},
  moon:{latitude:8.5*Math.PI/180,longitude:31.4*Math.PI/180},
};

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
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;
    if (this.orbit) { this.rotate(dx,dy); return true; }
    if (this.pose.zoom <= 1) return false;
    if (this.mode === 'auto') this.setZoom(this.pose.zoom);
    this.center.x -= dx * this.view.width / this.zoom;
    this.center.y += dy * this.view.height / this.zoom;
    return true;
  }

  saved = new Map();
  current = 'director';
  yaw = 0;
  pitch = 0;
  get orbit() { return ['pad','earth','moon'].includes(this.current); }
  activate(id) {
    if (this.current===id) return;
    const {yaw,pitch,zoom,center,mode}=this;
    this.saved.set(this.current,{yaw,pitch,zoom,center,mode});
    this.current=id;
    this.useAuto();
    if(id!=='director') Object.assign(this,this.saved.get(id));
  }
  rotate(dx,dy) {
    this.mode='manual';
    this.yaw=(this.yaw-dx*Math.PI*2/this.zoom)%(Math.PI*2);
    const next=this.pitch+dy*Math.PI/this.zoom;
    const site=SITES[this.current];
    this.pitch=site ? clamp(next,-Math.PI/2-site.latitude,Math.PI/2-site.latitude)
      : clamp(next,-.123,1.05);
  }
  useAuto() {
    this.mode='auto';
    this.yaw=this.pitch=0;
    this.zoom=1;
    this.center={x:0,y:0};
  }
}

export const FEEDS=['director','pad','earth','moon','chase'];
export const ANGLES=['ground','satellite','lunar','overhead'];
export function cameraView(feed) {
  return FEEDS.includes(feed)||ANGLES.includes(feed) ? feed : null;
}
export function directorFeed(frame) {
  if(frame.returning) return frame.time<87?'lunar':frame.time<102?'satellite':frame.time<114?'chase':'pad';
  if(frame.lunar) return 'lunar';
  if(frame.space) return 'satellite';
  return frame.time>=24?'chase':'ground';
}
