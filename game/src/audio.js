// Synthesized sound, no audio files: a WebAudio whistle, the thump of a kick, a pass
// tap and a crowd that swells when a goal goes in. Everything is built from oscillators
// and filtered noise, and nothing plays until the player has interacted with the page.

export function createAudio() {
  let ctx = null;
  let crowdGain = null;
  let crowdNodes = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      // A looping crowd bed: brown-ish noise through a low-pass, kept quiet until a goal.
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.0;
      source.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(ctx.destination);
      source.start();
      crowdNodes = { source, filter };
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, duration, type, gainValue, when = 0) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, ctx.currentTime + when);
    gain.gain.linearRampToValueAtTime(gainValue, ctx.currentTime + when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + duration + 0.05);
  }

  function noiseBurst(duration, gainValue, filterFreq) {
    if (!ctx) return;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
  }

  return {
    /** Call on the first user gesture so the browser unlocks audio. */
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
    },
    kick() {
      ensure();
      noiseBurst(0.09, 0.5, 900);
      tone(140, 0.1, 'sine', 0.35);
    },
    pass() {
      ensure();
      tone(320, 0.07, 'triangle', 0.18);
    },
    whistle(times = 1) {
      ensure();
      for (let i = 0; i < times; i += 1) {
        tone(2350, 0.28, 'square', 0.12, i * 0.35);
        tone(2480, 0.28, 'square', 0.08, i * 0.35);
      }
    },
    goal() {
      ensure();
      if (!ctx || !crowdGain) return;
      // The crowd roars: swell the bed, then let it fall back over a few seconds.
      const now = ctx.currentTime;
      crowdGain.gain.cancelScheduledValues(now);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, now);
      crowdGain.gain.linearRampToValueAtTime(0.5, now + 0.15);
      crowdGain.gain.exponentialRampToValueAtTime(0.03, now + 4);
      tone(523, 0.5, 'triangle', 0.2);
      tone(659, 0.5, 'triangle', 0.2, 0.12);
      tone(784, 0.8, 'triangle', 0.22, 0.24);
      this.whistle(1);
    },
  };
}
