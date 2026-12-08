// All sound is synthesised live with WebAudio: no audio files ship with the
// game, so nothing is ever fetched. Sounds only start after a user gesture.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let crowdNodes = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  // A short thump: a sine that falls fast in pitch, like a boot on a ball.
  function thump(volume, pitch) {
    if (!ensure()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, pitch * 0.4), now + 0.09);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  // A referee whistle: two square-wave blasts a fifth apart.
  function whistle(blasts) {
    if (!ensure()) return;
    const now = ctx.currentTime;
    for (let i = 0; i < blasts; i += 1) {
      const start = now + i * 0.32;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(2350, start);
      osc.frequency.setValueAtTime(2650, start + 0.12);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.08, start + 0.02);
      gain.gain.setValueAtTime(0.08, start + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + 0.3);
    }
  }

  // A crowd roar: looped filtered noise that swells, then fades.
  function cheer() {
    if (!ensure()) return;
    const now = ctx.currentTime;
    const length = Math.floor(ctx.sampleRate * 1.8);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
    source.stop(now + 1.8);
  }

  // The low murmur under a match: a quiet looped noise bed that can swell.
  function startCrowdBed() {
    if (!ensure() || crowdNodes) return;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * 0.5;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.02;
    source.connect(filter);
    filter.connect(crowdGain);
    crowdGain.connect(master);
    source.start();
    crowdNodes = { source };
  }

  function setCrowd(level) {
    if (crowdGain) crowdGain.gain.linearRampToValueAtTime(level, ctx.currentTime + 0.4);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
      startCrowdBed();
    },
    kick(hard) {
      thump(hard ? 0.5 : 0.28, hard ? 190 : 150);
    },
    bounce() {
      thump(0.12, 110);
    },
    whistle,
    cheer,
    setCrowd,
  };
}
