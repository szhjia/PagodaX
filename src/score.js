import { DURATION, MOON_HOLD } from './flight.js';

// “月下长安” — 80 bpm, 4/4, a D pentatonic theme. Each row spans two bars.
// MIDI pitches. The theme opens out an octave above Earth, resolves at contact.
const phrases = [
  [38, [62, 69, 71, 69, 66]],
  [35, [64, 66, 69, 62]],
  [31, [59, 62, 66, 69, 71, 74]],
  [33, [76, 74, 71, 69, 66, 64]],
  [35, [62, 66, 69, 71, 76, 74]],
  [31, [71, 69, 66, 62, 64]],
  [38, [66, 69, 74, 76, 78, 81]],
  [33, [76, 74, 71, 69]],
  [38, [81, 78, 76, 74, 69]],
  [35, [71, 74, 76, 78, 81, 83]],
  [31, [81, 78, 76, 74, 71]],
  [33, [69, 71, 66, 64]],
  [38, [62, 69, 74]],
  // Homeward. Eight more two-bar phrases, with the opening motif at rest.
  [31, [74, 71, 69, 66]],
  [33, [69, 71, 74, 76, 78]],
  [35, [81, 76, 74, 71, 69]],
  [38, [74, 76, 78, 81, 83, 81]],
  [31, [83, 81, 78, 76, 74]],
  [33, [71, 69, 66, 64, 62]],
  [35, [62, 69, 71, 69, 66]],
  [38, [62, 69, 74]],
];

export async function renderScore() {
  const sampleRate = 24000;
  const ctx = new OfflineAudioContext(2, DURATION * sampleRate, sampleRate);
  const master = ctx.createGain();
  master.gain.setValueAtTime(.8, 0);
  master.gain.setValueAtTime(.8, MOON_HOLD-3);
  master.gain.linearRampToValueAtTime(0, MOON_HOLD-.08);
  master.gain.linearRampToValueAtTime(.8, MOON_HOLD+.6);
  master.gain.setValueAtTime(.8, DURATION-3);
  master.gain.linearRampToValueAtTime(0, DURATION-.08);
  master.connect(ctx.destination);

  const strings = ctx.createPeriodicWave(new Float32Array(7), new Float32Array([0,1,.24,.11,.08,.03,.015]));
  const silk = ctx.createPeriodicWave(new Float32Array(8), new Float32Array([0,1,.45,.28,.052,.065,.03,.014]));
  const echo = ctx.createDelay();
  echo.delayTime.value = .5625;
  const tail = ctx.createGain();
  tail.gain.value = .24;
  echo.connect(tail).connect(echo);
  tail.connect(master);
  const stereo = [-.55,0,.55].map(pan => {
    const channel = ctx.createStereoPanner();
    channel.pan.value = pan;
    channel.connect(master);
    channel.connect(echo);
    return channel;
  });
  function tone(at, midi, duration, volume, attack, channel, wave, detune=0) {
    const voice = ctx.createOscillator(), amp = ctx.createGain();
    if (wave) voice.setPeriodicWave(wave);
    voice.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    voice.detune.value = detune;
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(volume, at + attack);
    if (wave === strings) {
      amp.gain.setValueAtTime(volume*.78, at + duration*.68);
      amp.gain.linearRampToValueAtTime(0, at + duration);
    } else amp.gain.exponentialRampToValueAtTime(.00001, at + duration);
    voice.connect(amp).connect(stereo[channel]);
    voice.start(at);
    voice.stop(at + duration);
  }

  phrases.forEach(([root,melody], index) => {
    const bar = index * 6;
    const running = index >= 2 && index <= 6;
    const chord = [root, root+7, root+12, root+19];
    for (const [i,note] of chord.entries()) {
      tone(bar, note, 7.4, [.068,.026,.029,.017][i], 1.3, i%3, strings, -4);
      tone(bar, note, 7.8, .019, 1.7, 2-i%3, strings, 4);
    }
    const beats = melody.length === 3 ? [0,.5,1] : melody.length === 4 ? [0,2,3,5] : [0,1.5,2,3,5,6.5];
    melody.forEach((note,i) => {
      const at = bar + .75 * beats[i];
      tone(at, note, 3.8, .114, .013, 1, silk);
      tone(at+.012, note+12, 2.2, .024, .016, i%2*2, undefined, 5);
      if (index >= 7) tone(at, note-12, 3.7, .038, .46, 0, strings);
    });
    if (running || index===9 || (index>=14 && index<=17)) {
      for(let i=0; i<16; i++) {
        const note = chord[[0,2,1,3,2,1,3,2][i%8]];
        tone(bar+i*.375, note+12, 1.5, i%4 ? .029 : .047, .022, i%2*2, silk);
        if (i%4===0) tone(bar+i*.375,root-12,.82,.074,.02,1);
      }
    }
  });
  return ctx.startRendering();
}
