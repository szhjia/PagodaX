import './style.css';
import './phone.css';
import {enableLandscape,localRect,localPoint} from './phone.js';
import { visits } from './visits.js';
import { t, getLocale, setLocale, applyTranslations } from './i18n.js';
import { DURATION, MOON_HOLD, RETURN_PHASES, LIFTOFF_TIME, TRACKING_END, TRACKING_DURATION, ORBIT_TIME, DESCENT_TIME, PHASES, MissionClock, sampleFlight, formatMissionTime, formatDuration, formatTelemetry } from './flight.js';
import { createFlightRenderer } from './renderer.js';
import { LOAD_STEPS } from './assets.js';
import { FlightAudio } from './audio.js';
import { CameraControl } from './camera-control.js';
import { cameraDeck } from './camera-deck.js';
import { sampleForecast, formatInsertion, orbitPath, orbitPoint, transferPoint, flownTransferPath, moonRoute } from './forecast.js';
import { visibilityColor } from './weather.js';
const $ = (id) => document.getElementById(id);
const disposeLandscape=enableLandscape();
const clock = new MissionClock();
const cameraControl = new CameraControl();
const audio = new FlightAudio();
const stage = $('stage');
const touchInput = matchMedia('(pointer: coarse)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const message = $('stage-message');
const progress = $('progress');
let unlocked=false;
const allStages=[...PHASES,...RETURN_PHASES];
for(const {start,tick} of allStages) {
  const button=document.createElement('button');
  button.dataset.time=start;
  button.hidden=start>=MOON_HOLD;
  button.dataset.i18n='tick.'+tick;
  button.title=formatDuration(start);
  $('phase-ticks').append(button);
}
const deck=cameraDeck($('camera-bank'),cameraControl,redrawCamera);
const journal=visits(deck,resetView,notify);
const flightControls=[$('play'), $('cam-menu'), $('postcard'), $('leg'), $('music'), $('photo'), $('zoom'), $('zoom-auto'), progress,
  ...document.querySelectorAll('.phase-ticks button,.camera-bank button,#angles button')];
const loadingShownAt = new Promise(resolve => requestAnimationFrame(() => resolve(performance.now())));
const loadingSurfaces = [...document.querySelectorAll('.site-header, main, .bottom-signoff')];
loadingSurfaces.forEach(element => { element.inert = true; });
let flight, available = false, raf = 0, previous = 0;
let launched = false, launchLatched = false, fallbackReason, soundUnavailable = false, fullscreenUnavailable = false;
applyTranslations();
const beijingTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const beijingDate = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
const profileSamples=Array.from({length:DURATION+1},(_,time)=>({time,altitude:sampleFlight(time).altitude}));
const maxAltitude=Math.max(...profileSamples.map(sample=>sample.altitude));
let lastProfileTime,lastProfileLeg;
$('orbit-far').setAttribute('d',orbitPath(false));
$('orbit-near').setAttribute('d',orbitPath(true));
const insertion=orbitPoint(.5);
$('orbit-transfer').setAttribute('d',`M60,7C67,1 82,0 ${insertion.x},${insertion.y}`);
$('orbit-insertion').setAttribute('cx',insertion.x);
$('orbit-insertion').setAttribute('cy',insertion.y);
const arrow=orbitPoint(1),nextArrow=orbitPoint(1.02);
$('orbit-direction').setAttribute('d','M-3,-1.7L0,0 -3,1.7');
$('orbit-direction').setAttribute('transform',`translate(${arrow.x} ${arrow.y}) rotate(${Math.atan2(nextArrow.y-arrow.y,nextArrow.x-arrow.x)*180/Math.PI})`);
let frames = 0, frameSeconds = 0, fps = 0;
let lastPlaying;

function text(id, value) { const el = $(id); if (el.textContent !== value) el.textContent = value; }
function updateTime(frame = clock.frame()) {
  const now=new Date();
  const parts=Object.fromEntries(beijingDate.formatToParts(now).map(part=>[part.type,part.value]));
  text('mission-date',parts.year+'.'+parts.month+'.'+parts.day);
  $('mission-date').dateTime=parts.year+'-'+parts.month+'-'+parts.day;
  const time = $('mission-time');
  if (launched && available) {
    text('clock-label', t('scene.clock'));
    text('mission-time', formatMissionTime(frame.time));
    time.removeAttribute('datetime');
  } else {
    text('clock-label', t('scene.beijing'));
    text('mission-time', beijingTime.format(now));
    time.dateTime = now.toISOString();
  }
}
updateTime();
// 待发射时只更新文字，不启动WebGL渲染循环。
const wallClockTimer = setInterval(() => { if (!launched || !available) updateTime(); }, 1000);
function placeMarker(marker) {
  if (!marker) return;
  updateCameraControls(marker.camera);
  journal.update(stage.dataset.feed,marker.pin);
  const target = $('target-marker');
  target.style.left = `${marker.x - marker.width / 2 - 5}px`;
  target.style.top = `${marker.y - marker.height / 2 - 5}px`;
  target.style.width = `${marker.width + 10}px`;
  target.style.height = `${marker.height + 10}px`;
  if(target.style.opacity==='1'){
    const sideSpace=marker.viewWidth-marker.x-marker.width/2;
    const tagWidth=marker.viewWidth<410?100:164;
    const leftSpace=marker.x-marker.width/2;
    target.dataset.flip=String(sideSpace<tagWidth && leftSpace>sideSpace);
    const offset=Math.max(0,Math.min(68,marker.viewHeight*.24)-marker.y+marker.height/2+5);
    target.style.setProperty('--label-y',offset+'px');
  }
}
function updateCameraControls(pose) {
  if (!pose) return;
  const value=pose.zoom.toFixed(2);
  $('zoom').value=value;
  $('zoom').setAttribute('aria-valuetext',t('zoom.value',{zoom:value}));
  text('zoom-value',value+'×');
  $('zoom-auto').setAttribute('aria-pressed',String(pose.mode==='auto'));
  document.querySelector('.zoom-control').dataset.mode=pose.mode;
  stage.dataset.canPan=String(available && (stage.dataset.feed==='pad'||cameraControl.orbit||pose.zoom>1.001));
}

function update(frame) {
  const shot=deck.update(frame);
  const {feed}=shot;
  stage.dataset.feed=feed;
  const marker = flight?.render(frame,shot);
  text('phase-label', launched ? t('phase.' + frame.phase) : t('phase.STANDBY'));
  stage.setAttribute('aria-label',t(cameraControl.orbit?'scene.orbitHelp':'camera.interaction'));
  const onMoon=shot.selection==='lunar'||shot.selection==='overhead';
  const globe=feed==='moon'||feed==='earth';
  let caption=launched?'caption.'+frame.phase:'scene.standby';
  if(cameraControl.orbit) caption=touchInput.matches?'scene.touchHint':'scene.orbitHint';
  else if(onMoon&&!frame.lunar) caption=frame.returning?'scene.moonGone':'scene.moonWaiting';
  else if(feed==='ground'&&frame.space) caption='scene.emptyPad';
  text('scene-caption',t(caption));
  updateTime(frame);
  updateInstrumentRotation(frame);
  const route=frame.space||frame.returning ? moonRoute(frame) : null;
  updateProfile(frame,route);
  const telemetry=formatTelemetry(frame);
  document.querySelector('.telemetry').dataset.longDistance=String(telemetry.distanceUnit==='unit.km');
  text('altitude-label',t(!frame.space?'telemetry.altitude':frame.moonRelative?'telemetry.moon':'telemetry.earth'));
  text('altitude',telemetry.altitude);
  text('altitude-unit',t(telemetry.distanceUnit));
  text('velocity',telemetry.speed);
  text('velocity-unit',t(telemetry.speedUnit));
  text('elapsed',formatDuration(frame.time));
  if(frame.returning) unlocked=true;
  const returnTrack=frame.returning;
  $('leg').hidden=!unlocked;
  text('leg',t(returnTrack?'control.outbound':'control.return'));
  progress.min=returnTrack?MOON_HOLD:0;
  progress.max=returnTrack?DURATION:MOON_HOLD;
  progress.value = frame.time;
  progress.style.setProperty('--progress', `${(frame.time-progress.min) / (progress.max-progress.min) * 100}%`);
  progress.setAttribute('aria-valuetext', t('timeline.value', { phase: t('phase.' + frame.phase), time: frame.time.toFixed(1) }));
  text('tracking-status', t(frame.time < LIFTOFF_TIME ? 'tracking.pad' : frame.time < TRACKING_END ? 'tracking.ascent' : 'tracking.complete'));
  text('tracking-time', t('tracking.time', {seconds: frame.flightSeconds.toFixed(1).padStart(4, '0')}));
  text('tracking-seconds', frame.flightSeconds.toFixed(1).padStart(4, '0'));
  $('tracking-view').dataset.flightSeconds = frame.flightSeconds.toFixed(3);
  const trackProgress = frame.flightSeconds / TRACKING_DURATION;
  $('trajectory-dot').setAttribute('cx', String(10 + trackProgress * 75));
  $('trajectory-dot').setAttribute('cy', String(40 - trackProgress ** 2 * 36));
  const weather=frame.haze > .85 ? 'weather.hazy' : frame.haze > .05 ? 'weather.clearing' : 'weather.clear';
  const destination=route||onMoon||globe;
  text('conditions',t(frame.landed ? 'scene.status' : destination ? 'scene.destination' : 'weather.conditions'));
  text('visibility-label',t(frame.landed ? 'scene.contact' : frame.returning?'scene.earthTarget':destination?'scene.moon':weather));
  const travel=route ? (frame.returning?102-route.x:route.x-16)/86 : 0;
  $('visibility-bar').style.width = (destination ? travel*100 : Math.max(5, (1-frame.haze)*100))+'%';
  $('visibility-bar').style.backgroundColor=destination?'var(--accent)':visibilityColor(frame.haze);
  const target = $('target-marker');
  target.style.opacity = feed==='ground' && launched && frame.time < LIFTOFF_TIME ? 1 : 0;
  placeMarker(marker);
  document.querySelector('.end-tagline').textContent=t(frame.returning?'scene.home':'scene.tagline');
  const finale=shot.selection==='director' && (feed==='lunar'||feed==='pad');
  $('end-card').style.opacity = finale && marker?.camera.mode==='auto'?frame.ending:0;
  $('end-card').setAttribute('aria-hidden',String($('end-card').style.opacity==='0'));
  stage.dataset.phase = launched ? frame.phase : 'STANDBY';
  stage.dataset.time = frame.time.toFixed(3);
  const currentStage = launched ? allStages.findLastIndex((item) => frame.time >= item.start && (item.start>=MOON_HOLD)===returnTrack) : -1;
  document.querySelectorAll('.phase-ticks button').forEach((button, i) => { button.hidden=(allStages[i].start>=MOON_HOLD)!==returnTrack; button.classList.toggle('active', i === currentStage); if (i === currentStage) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current'); });
  updateTransport(frame);
  audio.update(frame, clock.playing);
}

function engineState(frame) {
  if (frame.landed) return 'complete';
  if(frame.returning){
    if(frame.time<81) return 'ignition';
    if(frame.flame<=.01)return 'coast';
    return frame.time>=109?'brake':'nominal';
  }
  if (frame.space) {
    if (frame.flame <= .01) return 'coast';
    return frame.time >= DESCENT_TIME - 1 ? 'brake' : 'nominal';
  }
  if (frame.time > ORBIT_TIME - 5) return 'shutdown';
  if (frame.flame <= .01) return 'standby';
  return frame.time < LIFTOFF_TIME ? 'ignition' : 'nominal';
}

function updateProfile(frame,route) {
  const forecast=sampleForecast(frame.time,frame.returning);
  const altitude=(forecast.altitude/1000).toFixed(frame.altitude>1000000?0:2);
  text('forecast-eta',t(frame.landed?'forecast.landed':route?'forecast.landing':'forecast.insertion'));
  text('forecast-target',t(route?'forecast.site':'forecast.target'));
  text('orbit-altitudes',frame.returning?t('forecast.earth'):route?t('forecast.moon'):'320 × 340 '+t('unit.km'));
  text('orbit-elements',frame.returning?t('forecast.changan'):route?t('forecast.sea'):t('forecast.elements',{inclination:forecast.inclinationDeg,period:forecast.periodMinutes.toFixed(1)}));
  text('orbit-current-height',(route?'':'↑ ')+t('forecast.height',{altitude}));
  document.querySelector('.orbit-chart').setAttribute('aria-label',t(frame.returning?'forecast.homeward':route?'forecast.route':'forecast.current',{altitude,eta:formatInsertion(forecast.remaining),body:t(frame.moonRelative?'forecast.moon':'forecast.home')}));
  text('engine-state',t('engine.'+engineState(frame)));
  if (lastProfileTime===frame.time && lastProfileLeg===frame.returning) return;
  lastProfileLeg=frame.returning;
  lastProfileTime=frame.time;
  const point=sample=>[(1+sample.time/DURATION*258).toFixed(1),(33-Math.log1p(sample.altitude)/Math.log1p(maxAltitude)*29).toFixed(1)];
  const samples=profileSamples.filter(sample=>sample.time<frame.time);
  const current=point(frame);
  $('profile-line').setAttribute('points',[...samples.map(sample=>point(sample).join(',')),current.join(',')].join(' '));
  $('profile-dot').setAttribute('cx',current[0]);
  $('profile-dot').setAttribute('cy',current[1]);
  text('engine-output',String(Math.round(frame.flame*100)).padStart(3,'0')+'%');
  text('propellant-remaining',(frame.propellantRemaining*100).toFixed(1)+'%');
  text('propellant-used',(frame.propellantUsed*100).toFixed(1)+'%');
  $('propellant-fill').style.width=(frame.propellantRemaining*100)+'%';
  document.querySelector('.propellant-gauge').setAttribute('aria-valuenow',(frame.propellantRemaining*100).toFixed(1));
  $('engine-array').style.setProperty('--engine-power',frame.flame);
  text('engine-count',(frame.flame>.01?'09':'00')+' / 09');
  text('insertion-countdown',formatInsertion(forecast.remaining));
  for (const id of ['earth-orbit','orbit-pad']) $(id).setAttribute('visibility',route?'hidden':'visible');
  $('moon-route').setAttribute('visibility',route?'visible':'hidden');
  const craft=route??transferPoint(forecast.ascentProgress);
  $('orbit-flown').setAttribute('d',craft.path??flownTransferPath(forecast.ascentProgress));
  $('orbit-halo').setAttribute('cx',craft.x);$('orbit-halo').setAttribute('cy',craft.y);
  $('orbit-craft').setAttribute('cx',craft.x);
  $('orbit-craft').setAttribute('cy',craft.y);
}

const instrumentTabs=[...document.querySelectorAll('.instrument-tabs [role=tab]')];
const instrumentPanels=[...document.querySelectorAll('.instrument-panel')];
let lastInstrumentStep=-1;
function selectInstrument(index) {
  document.querySelector('.instrument-track').style.transform='translate3d('+(-index*100)+'%,0,0)';
  instrumentTabs.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;});
  instrumentPanels.forEach((panel,i)=>{panel.setAttribute('aria-hidden',String(i!==index));panel.inert=i!==index;});
}
function updateInstrumentRotation(frame) {
  const step=frame.time<LIFTOFF_TIME?-1:Math.floor((frame.time-LIFTOFF_TIME)/3);
  if(step===lastInstrumentStep) return;
  lastInstrumentStep=step;
  selectInstrument(frame.complete||frame.moonHold?instrumentTabs.length-1:step<0?0:step%instrumentTabs.length);
}
instrumentTabs.forEach((tab,index)=>{
  tab.addEventListener('click',()=>selectInstrument(index));
  tab.addEventListener('keydown',event=>{
    const next=event.key==='ArrowRight'?(index+1)%4:event.key==='ArrowLeft'?(index+3)%4:event.key==='Home'?0:event.key==='End'?3:undefined;
    if (next===undefined) return;
    event.preventDefault();selectInstrument(next);instrumentTabs[next].focus();
  });
});

function updateTransport(frame) {
  const waiting=frame.moonHold&&!clock.playing;
  if (frame.complete||waiting) launchLatched = false;
  const name=frame.complete?'Replay':frame.moonHold||frame.returning?'Return':'Launch';
  const started = clock.playing || (frame.time > 0 && !frame.complete && !waiting);
  const controlState = [name,clock.playing,launchLatched,started,available,getLocale()].join('-');
  if (lastPlaying !== controlState) {
    $('play').setAttribute('aria-label',name);
    $('play').querySelector('.launch-face').textContent=name.toUpperCase();
    const hold = $('hold');
    hold.hidden = !available || !started;
    hold.title = t(clock.playing ? 'control.pause' : 'control.resume');
    hold.setAttribute('aria-label',hold.title);
    hold.querySelector('path').setAttribute('d',clock.playing ? 'M7 4v12M13 4v12' : 'M6 4L16 10L6 16Z');
    $('play').title = started && !clock.playing ? t('control.resume') : $('play').getAttribute('aria-label');
    $('play').dataset.latched = String(launchLatched);
    $('play').setAttribute('aria-pressed', String(launchLatched));
    $('play').setAttribute('aria-busy', String(clock.playing));
    $('play').disabled = clock.playing || !available;
    lastPlaying = controlState;
  }
}

function loop(now) {
  raf = 0;
  if (!available || document.hidden) return;
  const delta = previous ? (now - previous) / 1000 : 0;
  previous = now;
  const frame = clock.tick(delta);
  update(frame);
  if (delta > 0 && delta < .3 && clock.playing) {
    frames++; frameSeconds += delta;
    if (frameSeconds >= 2) { fps = frames / frameSeconds; if (fps < 28) flight.reduceQuality(); frames = 0; frameSeconds = 0; }
  }
  if (clock.playing) raf = requestAnimationFrame(loop);
}
function wake() { if (available && !raf && !document.hidden) { previous = 0; raf = requestAnimationFrame(loop); } }
function pause() { clock.pause(); cancelAnimationFrame(raf); raf = 0; if (available) update(clock.frame()); }
function play() {
  if (!available) return;
  if(clock.time>=DURATION) { deck.direct(); unlocked=false; }
  message.hidden = true; launched = true; launchLatched = true; clock.play();
  // Initialize/resume audio inside the launch gesture to respect browser autoplay policy.
  audio.start().then(() => {
    soundUnavailable = false;
    updateUtilityLabels();
    audio.update(clock.frame(), clock.playing);
  }).catch(() => { soundUnavailable = true; updateUtilityLabels(); });
  update(clock.frame()); wake();
}
function seek(time,returnLeg=false) {
  if (!available) return;
  previous=0;
  clock.seek(Number(time),returnLeg);
  launched=clock.time>0 || clock.playing;
  message.hidden=true;
  update(clock.frame());
  if (!clock.playing) { cancelAnimationFrame(raf); raf = 0; }
}

$('play').addEventListener('click', play);
$('hold').addEventListener('click', () => {
  if (clock.playing) pause();
  else play();
});
$('leg').addEventListener('click',()=>{
  if(!unlocked)return;
  pause();
  seek(clock.returning?0:MOON_HOLD,!clock.returning);
});
const preview = $('preview-time');
progress.addEventListener('pointermove', event => {
  if (!available) return;
  const rect = localRect(progress);
  const fraction = Math.min(1, Math.max(0,(localPoint(event).x-rect.left)/rect.width));
  const seconds = Number(progress.min)+fraction*(progress.max-progress.min);
  const phase = (clock.returning?RETURN_PHASES:PHASES).findLast(item => item.start <= seconds);
  preview.textContent = t('phase.' + phase.key) + ' · ' + seconds.toFixed(1) + 's';
  preview.hidden = false;
  const half = preview.offsetWidth/2;
  preview.style.left = Math.min(rect.width-half,Math.max(half,fraction*rect.width)) + 'px';
});
for (const type of ['pointerleave','pointercancel','pointerup']) {
  progress.addEventListener(type, () => { preview.hidden = true; });
}
progress.addEventListener('input', () => seek(progress.value,clock.returning));
document.querySelectorAll('.phase-ticks button').forEach((button) => { button.disabled = true; button.addEventListener('click', () => seek(button.dataset.time,clock.returning)); });
function redrawCamera() { if (available) update(clock.frame()); }
$('zoom').addEventListener('input',event=>{cameraControl.setZoom(Number(event.target.value));redrawCamera();});
function resetView(){ cameraControl.useAuto();redrawCamera(); }
$('zoom-auto').addEventListener('click',resetView);
function takePadControl(){
  if(stage.dataset.feed==='pad'&&cameraControl.current==='director') deck.select('pad');
}
stage.addEventListener('wheel',event=>{
  if(!available||event.ctrlKey)return;
  takePadControl();
  if(!cameraControl.orbit)return;
  event.preventDefault();
  cameraControl.setZoom(cameraControl.pose.zoom*Math.exp(-event.deltaY*.002));
  redrawCamera();
},{passive:false});
let drag;
stage.addEventListener('pointerdown',event=>{
  if (!available || stage.dataset.canPan!=='true' || !event.isPrimary || event.button!==0 || drag) return;
  if (event.target.closest('button,input,a')) return;
  event.preventDefault();
  drag={id:event.pointerId,...localPoint(event)};
  stage.setPointerCapture(event.pointerId);
  stage.dataset.dragging='true';
});
stage.addEventListener('pointermove',event=>{
  if (!drag || drag.id!==event.pointerId) return;
  const {x,y}=localPoint(event);
  if(x===drag.x&&y===drag.y) return;
  takePadControl();
  const bounds=localRect(stage);
  cameraControl.pan((x-drag.x)/bounds.width,(y-drag.y)/bounds.height);
  drag.x=x;drag.y=y;
  redrawCamera();
});
function finishDrag(event) {
  if (!drag || drag.id!==event.pointerId) return;
  drag=undefined;stage.dataset.dragging='false';
  if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
}
for (const event of ['pointerup','pointercancel','lostpointercapture']) stage.addEventListener(event,finishDrag);
stage.addEventListener('dblclick',event=>{
  if (!available) return;
  if(event.target.closest('button,input,a'))return;
  if (cameraControl.orbit||cameraControl.mode === 'manual') cameraControl.useAuto();
  else {
    const rect = localRect(stage);
    cameraControl.zoomAt(2.4,(localPoint(event).x-rect.left)/rect.width,(localPoint(event).y-rect.top)/rect.height);
  }
  redrawCamera();
});
stage.addEventListener('keydown',event=>{
  if(event.target!==stage)return;
  if (available && event.code==='Space') {
    event.preventDefault();
    if (!event.repeat && !clock.frame().moonHold) clock.playing ? pause() : play();
    return;
  }
  if (!available || stage.dataset.canPan!=='true') return;
  const delta={ArrowLeft:[.05,0],ArrowRight:[-.05,0],ArrowUp:[0,.05],ArrowDown:[0,-.05]}[event.key];
  if (!delta) return;
  event.preventDefault();takePadControl();cameraControl.pan(...delta);redrawCamera();
});
$('music').addEventListener('click', async () => {
  try {
    await audio.toggle(clock.playing);
    soundUnavailable = false;
    updateUtilityLabels();
    audio.update(clock.frame(), clock.playing);
  } catch { soundUnavailable = true; updateUtilityLabels(); }
});
let photoTimer;
function notify(message){
  const toast=$('photo-message');
  toast.textContent=message;
  toast.hidden=false;
  clearTimeout(photoTimer);
  photoTimer=setTimeout(()=>{toast.hidden=true;},1600);
}
for (const id of ['photo','postcard']) $(id).addEventListener('click',async()=>{
  const feed=stage.dataset.feed;
  const name='PagodaX-'+(id==='postcard'?'postcard-':'')+feed+'-'+clock.time.toFixed(2)+'s.png';
  try {
    const decorate=id==='postcard'?journal.postcard(clock.frame(),feed):null;
    const url=URL.createObjectURL(await flight.photo(decorate));
    const link=document.createElement('a');
    link.download=name;
    link.href=url;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    notify(t('control.saved'));
  } catch { notify(t('control.photoFailed')); }
});
function updateUtilityLabels() {
  const soundKey=soundUnavailable?'control.soundUnavailable':audio.enabled?'control.soundOff':'control.soundOn';
  $('music').setAttribute('aria-pressed',String(audio.enabled));
  $('music').setAttribute('aria-label',t(soundKey));
  $('music').title=t(soundKey);
  $('music').disabled=!available||soundUnavailable;
  $('fullscreen').title = t(fullscreenUnavailable ? 'control.fullscreenUnavailable' : 'control.fullscreen');
}
updateUtilityLabels();
updateCameraControls(cameraControl.pose);
$('fullscreen').disabled = !document.fullscreenEnabled;
$('fullscreen').addEventListener('click', async () => {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.querySelector('.flight-window').requestFullscreen(); }
  catch { fullscreenUnavailable = true; updateUtilityLabels(); }
});

document.addEventListener('visibilitychange', () => {
  previous = 0;
  if (document.hidden) { cancelAnimationFrame(raf); raf = 0; audio.update(clock.frame(), false); }
  else { updateTime(); wake(); }
});
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) { pause(); }
});

function fitDesktop() {
  const main=document.querySelector('main');
  if(!matchMedia('(min-width:1001px) and (min-height:700px)').matches) {
    main.style.removeProperty('--desktop-width');return;
  }
  if(document.fullscreenElement) return;
  const viewportHeight=window.visualViewport?.height||innerHeight;
  const maxWidth=Math.min(1640,document.documentElement.clientWidth*.916);
  const frame=document.querySelector('.flight-window'),footer=document.querySelector('.bottom-signoff');
  const frameCss=getComputedStyle(frame),footerCss=getComputedStyle(footer);
  const borderY=parseFloat(frameCss.borderTopWidth)+parseFloat(frameCss.borderBottomWidth);
  const borderX=parseFloat(frameCss.borderLeftWidth)+parseFloat(frameCss.borderRightWidth);
  let width=maxWidth;
  // Narrowing can move telemetry to two rows. Measure that row budget again.
  for(let pass=0;pass<6;pass++) {
    main.style.setProperty('--desktop-width',width+'px');
    const fixedHeight=[document.querySelector('.site-header'),document.querySelector('.telemetry'),document.querySelector('.playback'),footer].reduce((sum,el)=>sum+el.getBoundingClientRect().height,0)+parseFloat(footerCss.marginTop)+parseFloat(footerCss.marginBottom)+borderY;
    const nextWidth=Math.min(width,Math.max(1,viewportHeight-fixedHeight-1)*1.95+borderX);
    if(Math.abs(nextWidth-width)<.5) break;
    width=nextWidth;
  }
}
window.addEventListener('resize',fitDesktop);
window.visualViewport?.addEventListener('resize',fitDesktop);
document.addEventListener('fullscreenchange',fitDesktop);
fitDesktop();
function staticFallback(reason) {
  available = false;
  clock.pause(); cancelAnimationFrame(raf); raf = 0;
  audio.update(clock.frame(), false);
  flight?.dispose(); flight = undefined;
  $('tracking-panel').dataset.visible = 'false';
  $('tracking-panel').setAttribute('aria-hidden', 'true');
  $('tracking-panel').inert = true;
  for (const el of flightControls) el.disabled = true;
  stage.dataset.ready = 'fallback'; stage.dataset.phase = 'STATIC';
  stage.dataset.feed = 'ground';
  deck.direct();
  journal.update(null,null);
  $('end-card').style.opacity = 0;
  $('end-card').setAttribute('aria-hidden','true');
  $('target-marker').style.opacity = 0;
  fallbackReason = reason;
  renderFallbackMessage();
  updateTransport(clock.frame());
  updateTime();
}

function renderFallbackMessage() {
  deck.update(sampleFlight(0));
  message.hidden = false;
  message.replaceChildren();
  const paragraph = document.createElement('p');
  paragraph.textContent = t(fallbackReason === 'WEBGL_UNAVAILABLE' ? 'fallback.static' : fallbackReason === 'CONTEXT_LOST' ? 'fallback.context' : 'fallback.assets');
  const detail = document.createElement('span'); detail.textContent = t('fallback.detail'); paragraph.append(detail);
  message.append(paragraph);
  if (fallbackReason !== 'WEBGL_UNAVAILABLE') {
    const retry = document.createElement('button'); retry.className = 'retry'; retry.textContent = t('fallback.retry');
    retry.onclick = () => location.reload(); message.append(retry);
  }
  text('phase-label', t('fallback.phase'));
}
$('language').addEventListener('click', () => {
  setLocale(getLocale() === 'en' ? 'zh-CN' : 'en');
  applyTranslations();
  fitDesktop();
  updateUtilityLabels();
  if (available) update(clock.frame());
  else {
    if (fallbackReason) renderFallbackMessage();
    updateTransport(clock.frame());
    updateCameraControls(cameraControl.pose);
    updateTime();
  }
});

function loadingProgress(completed) {
  $('loading-progress').setAttribute('aria-valuenow', String(completed));
  $('loading-progress').style.setProperty('--load-progress', completed / LOAD_STEPS);
  $('loading-count').textContent = `${String(completed).padStart(2,'0')} / ${String(LOAD_STEPS).padStart(2,'0')}`;
  const key = completed === LOAD_STEPS ? 'loading.ready' : completed >= LOAD_STEPS-1 ? 'loading.cameras' : 'loading.images';
  $('loading-step').dataset.i18n = key;
  $('loading-step').textContent = t(key);
}
try {
  flight = await createFlightRenderer($('flight-visuals'), () => staticFallback('CONTEXT_LOST'), placeMarker, cameraControl, loadingProgress);
  available = true;
  for (const el of flightControls) el.disabled = false;
  applyTranslations();
  updateUtilityLabels();
  message.hidden = true;
  update(sampleFlight(0));
  loadingProgress(LOAD_STEPS);
} catch (error) { staticFallback(error.message); }
finally {
  const shownAt = await loadingShownAt;
  // The minimum runs alongside downloads, never after them. Let the final
  // progress update settle before starting the handoff on a slower connection.
  const progressSettle = available && !reducedMotion.matches ? 240 : 0;
  await new Promise(resolve => setTimeout(resolve, Math.max(0, 1500 - (performance.now() - shownAt), progressSettle)));
  document.body.dataset.loading = 'false';
  $('preloader').setAttribute('aria-hidden', 'true');
  $('preloader').inert = true;
  const fadeDuration = parseFloat(getComputedStyle($('preloader')).transitionDuration) * 1000;
  if (fadeDuration > 0) await new Promise(resolve => setTimeout(resolve, fadeDuration));
  $('preloader').hidden = true;
  loadingSurfaces.forEach(element => { element.inert = false; });
  if (available) stage.dataset.ready = 'true';
}

// 仅显式检查链接提供只读统计和确定性帧控制，不出现在普通用户界面。
if (new URLSearchParams(location.search).has('inspect')) {
  window.__PAGODAX__ = {
    pause, play, seek,
    state: () => ({ time: clock.time, playing: clock.playing, waiting: !launched, available, fps, ...flight?.stats() }),
  };
}
window.addEventListener('pagehide', () => { pause(); });
if (import.meta.hot) import.meta.hot.dispose(() => { disposeLandscape(); clearInterval(wallClockTimer); cancelAnimationFrame(raf); window.removeEventListener('resize',fitDesktop); window.visualViewport?.removeEventListener('resize',fitDesktop); document.removeEventListener('fullscreenchange',fitDesktop); flight?.dispose(); audio.dispose(); });
