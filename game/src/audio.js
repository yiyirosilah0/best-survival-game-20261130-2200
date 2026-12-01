// All sound is synthesized with WebAudio: no audio files, no network. The context is
// created on the first user gesture (a key or click), so the game stays silent on the
// title screen until the player starts it.

export function createAudio() {
  let context = null;
  let master = null;
  let crackleTimer = 0;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.35;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || context.state === 'suspended') return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(dur, vol, filterFreq) {
    if (!ensure() || context.state === 'suspended') return;
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * dur));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  return {
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    chop() {
      noise(0.09, 0.5, 900);
      tone(180, 0.08, 'square', 0.18, 90);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.25, 990);
    },
    eat() {
      tone(300, 0.07, 'triangle', 0.3, 220);
      tone(420, 0.08, 'triangle', 0.22, 300);
    },
    build() {
      noise(0.16, 0.45, 500);
      tone(120, 0.18, 'sine', 0.35, 60);
    },
    denied() {
      tone(160, 0.12, 'square', 0.18, 120);
    },
    hurt() {
      tone(220, 0.18, 'sawtooth', 0.3, 70);
    },
    growl() {
      tone(70, 0.7, 'sawtooth', 0.22, 45);
      noise(0.5, 0.12, 300);
    },
    dawn() {
      tone(523, 0.35, 'sine', 0.22);
      tone(784, 0.5, 'sine', 0.2);
    },
    dusk() {
      tone(392, 0.4, 'sine', 0.2, 311);
      tone(311, 0.6, 'sine', 0.18, 233);
    },
    win() {
      [523, 659, 784, 1047].forEach((freq, i) => {
        setTimeout(() => tone(freq, 0.4, 'triangle', 0.28), i * 140);
      });
    },
    lose() {
      [392, 330, 262, 196].forEach((freq, i) => {
        setTimeout(() => tone(freq, 0.45, 'triangle', 0.24), i * 160);
      });
    },
    /** A soft fire crackle, called while the player stands near a lit campfire. */
    crackle(dt, nearFire) {
      if (!nearFire) return;
      crackleTimer -= dt;
      if (crackleTimer <= 0) {
        crackleTimer = 0.25 + Math.random() * 0.5;
        noise(0.05, 0.08 + Math.random() * 0.08, 2400);
      }
    },
  };
}
