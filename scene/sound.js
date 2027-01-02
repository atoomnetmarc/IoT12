// The sounds of the workbench. All sounds are calculated; there are no recordings.

const VOLUME = 0.5;
const BUBBLES_PER_SECOND = 24;
const ALARM = { frequency: 3100, beeps: 3, beepSeconds: 0.12, pauseSeconds: 0.1, repeatSeconds: 1.5 };
const JINGLE = [523, 659, 784, 1047]; // Hz
const FADE_SECONDS = 0.08;

export class Sound {
  constructor() {
    this.context = null;
    this.on = false;
    this.nextAlarm = 0;
    // A mouse counts from pointerdown, a finger from pointerup
    for (const type of ["pointerdown", "pointerup", "keydown"]) addEventListener(type, () => this.start());
    this.pcmEnd = 0;
  }

  /** The browser allows sound only after an action of the visitor. */
  setOn(on) {
    this.on = on;
    if (on) this.start();
    else this.context?.suspend();
  }

  start() {
    if (!this.on || !navigator.userActivation.hasBeenActive) return;
    if (!this.context) this.create();
    this.context.resume();
  }

  get plays() {
    return this.on && this.context?.state === "running";
  }

  create() {
    this.context = new AudioContext();
    this.output = this.context.createGain();
    this.output.gain.value = VOLUME;
    this.output.connect(this.context.destination);
    const length = this.context.sampleRate * 2;
    this.noise = this.context.createBuffer(1, length, this.context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
    this.sizzle = this.noiseLoop("highpass", 3800);
    this.rumble = this.noiseLoop("lowpass", 260);
  }

  /** Filtered noise that plays all the time. Returns its volume control. */
  noiseLoop(type, frequency) {
    const source = new AudioBufferSourceNode(this.context, { buffer: this.noise, loop: true });
    const filter = new BiquadFilterNode(this.context, { type, frequency });
    const gain = new GainNode(this.context, { gain: 0 });
    source.connect(filter).connect(gain).connect(this.output);
    source.start();
    return gain.gain;
  }

  /** Plays a tone that slides from one frequency to another and fades out. */
  tone({ type = "sine", from, to = from, volume, seconds, delay = 0 }) {
    if (!this.plays) return;
    const start = this.context.currentTime + delay;
    const oscillator = new OscillatorNode(this.context, { type, frequency: from });
    const gain = new GainNode(this.context, { gain: 0 });
    oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.004);
    gain.gain.setTargetAtTime(0, start + seconds * 0.6, seconds * 0.15);
    oscillator.connect(gain).connect(this.output);
    oscillator.start(start);
    oscillator.stop(start + seconds * 1.6);
  }

  click() {
    this.tone({ type: "square", from: 1900, to: 300, volume: 0.25, seconds: 0.02 });
    this.tone({ from: 190, to: 90, volume: 0.6, seconds: 0.05 });
  }

  /** A pad comes loose. */
  crack() {
    this.tone({ type: "sawtooth", from: 900, to: 70, volume: 0.35, seconds: 0.09 });
  }

  jingle() {
    JINGLE.forEach((from, i) => this.tone({ type: "triangle", from, volume: 0.25, seconds: 0.22, delay: i * 0.11 }));
  }

  /** `sizzling` and `bubbling` go from 0 to 1. */
  update(seconds, { sizzling, bubbling, alarm }) {
    if (!this.plays) return;
    const now = this.context.currentTime;
    this.sizzle.setTargetAtTime(sizzling * 0.22 * (0.7 + Math.random() * 0.6), now, FADE_SECONDS);
    this.rumble.setTargetAtTime(bubbling * 0.5, now, FADE_SECONDS);
    if (Math.random() < seconds * BUBBLES_PER_SECOND * bubbling) {
      const from = 180 + Math.random() * 320;
      this.tone({ from, to: from * 2.1, volume: 0.16, seconds: 0.05 + Math.random() * 0.05 });
    }
    if (alarm && now >= this.nextAlarm) this.soundAlarm(now);
  }

  soundAlarm(now) {
    this.nextAlarm = now + ALARM.repeatSeconds;
    for (let i = 0; i < ALARM.beeps; i++) {
      const delay = i * (ALARM.beepSeconds + ALARM.pauseSeconds);
      this.tone({ type: "square", from: ALARM.frequency, volume: 0.07, seconds: ALARM.beepSeconds, delay });
    }
  }

  /** Plays what the firmware sends to its amplifier: 16-bit samples, one or more channels. */
  playPcm({ pcm, sampleRate, channels }) {
    if (!this.plays) return;
    const samples = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length >> 1);
    const buffer = this.context.createBuffer(1, samples.length / channels, sampleRate);
    buffer.getChannelData(0).forEach((_, i, data) => { data[i] = samples[i * channels] / 32768; });
    const source = new AudioBufferSourceNode(this.context, { buffer });
    source.connect(this.output);
    this.pcmEnd = Math.max(this.pcmEnd, this.context.currentTime + 0.05);
    source.start(this.pcmEnd);
    this.pcmEnd += buffer.duration;
  }
}
