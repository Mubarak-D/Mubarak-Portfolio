// Sound + haptics, synthesised with WebAudio (no audio files to load).
// Browsers only allow audio after a user gesture, so nothing plays until the first tap/click.
// Haptics use navigator.vibrate: Android Chrome/Firefox; iOS Safari has no web vibration API.
let ctx;
// storage can throw when blocked; sound then defaults on and the toggle still works for the visit
const store = (v) => {
  try {
    return v === undefined ? localStorage.getItem('sound') : localStorage.setItem('sound', v);
  } catch {}
};
let on = store() !== 'off';

function tone(freq, { to, dur = 0.08, type = 'sine', gain = 0.05, delay = 0 } = {}) {
  if (!on) return;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
const buzz = (pattern) => on && navigator.vibrate?.(pattern);

export const feel = {
  get on() {
    return on;
  },
  toggle() {
    on = !on;
    store(on ? 'on' : 'off');
    if (on) tone(660, { to: 990, dur: 0.12, type: 'triangle', gain: 0.05 });
    return on;
  },
  click() {
    tone(900, { to: 520, dur: 0.07, type: 'triangle', gain: 0.05 });
    buzz(8);
  },
  hover() {
    tone(1700, { dur: 0.035, gain: 0.012 });
  },
  whoosh() {
    tone(180, { to: 720, dur: 0.55, gain: 0.035 });
    tone(360, { to: 1440, dur: 0.45, type: 'triangle', gain: 0.012, delay: 0.05 });
    buzz(14);
  },
  // tapping the glass: a liquid "bloop" whose pitch varies a little each time
  bloop() {
    const k = 0.85 + Math.random() * 0.4;
    tone(420 * k, { to: 110 * k, dur: 0.38, gain: 0.09 });
    tone(840 * k, { to: 300 * k, dur: 0.18, type: 'triangle', gain: 0.02, delay: 0.02 });
    buzz([12, 40, 18]);
  },
};
