// A short synthesized chime for hitting the daily goal. No audio files.
// Browsers only let a page make sound after someone has tapped or typed on it, so the audio
// context is opened on the first tap and a chime that comes earlier waits for the next one.

let ctx: AudioContext | null = null;
let waiting = false;

function context(): AudioContext | null {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Call once on mount: unlocks audio on the first tap or key press. */
export function primeAudio() {
  const unlock = () => {
    context();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

function play(ac: AudioContext) {
  const t0 = ac.currentTime + 0.02;
  const master = ac.createGain();
  master.gain.value = 0.22;
  master.connect(ac.destination);

  // Rising arpeggio, then a bright held chord.
  const notes: [number, number, number][] = [
    [523.25, 0, 0.18], // C5
    [659.25, 0.09, 0.18], // E5
    [783.99, 0.18, 0.2], // G5
    [1046.5, 0.27, 0.9], // C6
    [1318.5, 0.27, 0.9], // E6
  ];
  for (const [freq, at, len] of notes) {
    for (const [type, level, detune] of [["triangle", 1, 0], ["sine", 0.45, 1200]] as const) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      const s = t0 + at;
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(level, s + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, s + len);
      osc.connect(g).connect(master);
      osc.start(s);
      osc.stop(s + len + 0.05);
    }
  }
}

/** Plays the chime now, or on the next tap if the browser hasn't allowed sound yet. */
export function playCheer() {
  const ac = context();
  if (!ac) return;
  if (ac.state === "running") return play(ac);
  void ac.resume();
  // resume() can stay pending until a tap, so check shortly after instead of awaiting it.
  window.setTimeout(() => {
    if (ac.state === "running") return play(ac);
    if (waiting) return;
    waiting = true;
    const later = () => {
      waiting = false;
      window.removeEventListener("pointerdown", later);
      window.removeEventListener("keydown", later);
      void ac.resume().then(() => play(ac));
    };
    window.addEventListener("pointerdown", later);
    window.addEventListener("keydown", later);
  }, 250);
}
