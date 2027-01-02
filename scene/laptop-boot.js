// The pictures of the QuBit-V Q5 when it starts and stops. This RISC-V quantum computer does not exist.

const WIDTH = 1200;
const HEIGHT = 750;
const TAU = Math.PI * 2;
const STREAKS = 140;
const QUBITS = 1024;
const ROOM_KELVIN = 295;
const COLD_KELVIN = 0.015;
const LOG_START = 0.35;
const LOG_INTERVAL = 0.16;
const REVEAL_START = 3.1;

export const BOOT_SECONDS = 3.6;
export const STOP_SECONDS = 1.3;

const LOG = [
  "QuBit-V Q5 firmware 5.0, rv128gcq_zqubit",
  "hart 0: online   hart 1: online",
  "hart 2: online and offline",
  "memory: 640 Kqubit, enough for anybody",
  "cryostat: helium pump on",
  "entangling qubits",
  "Schrodinger check: OK and not OK",
  "cat: alive (do not look again)",
  "error correction: 3 of 2 votes",
  "RAM and ROM swapped, results the same",
  "fast boot: done before it started",
  "TURBO on",
  "parallel worlds: mounted read-only",
  "looking at the screen: wave function collapses",
];

const clamp = (value) => Math.min(1, Math.max(0, value));
const ease = (value) => clamp(value) ** 2 * (3 - 2 * clamp(value));
/** A number that looks random and stays the same. */
const noise = (i) => Math.abs(Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1;

function drawStreaks(context, seconds, { accent }) {
  const speed = ease(seconds / 2.6);
  context.strokeStyle = accent;
  context.lineWidth = 2;
  for (let i = 0; i < STREAKS; i++) {
    const angle = noise(i) * TAU;
    const distance = ((noise(i + 500) + seconds * (0.15 + speed * 1.5)) % 1) ** 2 * 900;
    const length = 2 + distance * speed * 0.35;
    context.globalAlpha = clamp(distance / 500) * 0.55;
    context.beginPath();
    context.moveTo(860 + Math.cos(angle) * distance, 300 + Math.sin(angle) * distance);
    context.lineTo(860 + Math.cos(angle) * (distance + length), 300 + Math.sin(angle) * (distance + length));
    context.stroke();
  }
  context.globalAlpha = 1;
}

/** The state of a qubit as an arrow in a sphere. */
function drawQubit(context, seconds, { text, accent }) {
  const radius = 165 * ease(seconds / 0.8);
  const turn = seconds * 1.5 + seconds ** 3 * 0.9;
  context.save();
  context.translate(860, 300);
  context.strokeStyle = text;
  context.lineWidth = 1.5;
  context.globalAlpha = 0.6;
  for (let i = 0; i < 6; i++) {
    context.beginPath();
    context.ellipse(0, 0, Math.abs(Math.cos(turn * 0.3 + (i * Math.PI) / 6)) * radius, radius, 0, 0, TAU);
    context.stroke();
  }
  for (const height of [-0.6, 0, 0.6]) {
    const width = Math.sqrt(1 - height ** 2) * radius;
    context.beginPath();
    context.ellipse(0, height * radius, width, width * 0.28, 0, 0, TAU);
    context.stroke();
  }
  context.strokeStyle = context.fillStyle = accent;
  context.lineWidth = 6;
  for (let echo = 0; echo < 9; echo++) {
    const angle = turn - echo * 0.13;
    const tilt = 0.9 + Math.sin(angle * 0.37) * 0.5;
    const [x, y] = [Math.cos(angle) * Math.sin(tilt) * radius, -Math.cos(tilt) * radius + Math.sin(angle) * Math.sin(tilt) * radius * 0.28];
    context.globalAlpha = 1 - echo / 9;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(x, y);
    context.stroke();
    context.beginPath();
    context.arc(x, y, 10 - echo, 0, TAU);
    context.fill();
  }
  context.globalAlpha = 1;
  context.font = "26px ui-monospace, monospace";
  context.textAlign = "center";
  context.fillText("|0>", 0, -radius - 18);
  context.fillText("|1>", 0, radius + 36);
  context.restore();
}

function drawMeters(context, seconds, { text, accent }) {
  const progress = ease((seconds - 0.4) / 2.3);
  const kelvin = ROOM_KELVIN * (COLD_KELVIN / ROOM_KELVIN) ** progress;
  const temperature = kelvin < 1 ? `${(kelvin * 1000).toFixed(0)} mK` : `${kelvin.toFixed(1)} K`;
  context.fillStyle = text;
  context.font = "24px ui-monospace, monospace";
  context.fillText(`temperature ${temperature}`, 660, 570);
  context.fillText(`entangled ${Math.round(progress * QUBITS)}/${QUBITS}`, 930, 570);
  context.strokeStyle = text;
  context.lineWidth = 2;
  context.strokeRect(60, 660, 1080, 34);
  context.fillStyle = accent;
  for (let i = 0; i < 54 * progress; i++) context.fillRect(66 + i * 19.8, 666, 15, 22);
}

function drawTurbo(context, seconds, { accent }) {
  const age = seconds - 2;
  if (age < 0) return;
  const size = 60 + 200 * (1 - ease(age / 0.18));
  context.save();
  context.translate(860, 632);
  context.transform(1, 0, -0.25, 1, 0, 0);
  context.font = `900 ${size}px system-ui, sans-serif`;
  context.textAlign = "center";
  context.fillStyle = accent;
  context.globalAlpha = clamp(age / 0.1) * (0.8 + 0.2 * Math.sin(age * 50));
  context.fillText("TURBO", 0, 10);
  context.restore();
}

/** Draws the start. The page comes through the picture at the end. */
export function drawBoot(context, seconds, colors) {
  context.globalCompositeOperation = "source-over";
  context.fillStyle = "#000";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.save();
  const [wide, high] = [ease(seconds / 0.14), Math.max(0.006, ease((seconds - 0.12) / 0.16))];
  context.beginPath();
  context.rect((WIDTH * (1 - wide)) / 2, (HEIGHT * (1 - high)) / 2, WIDTH * wide, HEIGHT * high);
  context.clip();
  context.fillStyle = seconds < 0.2 ? colors.text : colors.background;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  if (seconds > 0.2) {
    drawStreaks(context, seconds, colors);
    drawQubit(context, seconds - 0.2, colors);
    context.fillStyle = colors.accent;
    context.font = "700 44px ui-monospace, monospace";
    context.fillText("QuBit-V Q5", 60, 92);
    context.fillStyle = colors.text;
    context.font = "21px ui-monospace, monospace";
    LOG.slice(0, Math.max(0, Math.ceil((seconds - LOG_START) / LOG_INTERVAL)))
      .forEach((line, i) => context.fillText(line, 60, 150 + i * 34, 590));
    drawMeters(context, seconds, colors);
    drawTurbo(context, seconds, colors);
  }
  context.restore();

  const reveal = (seconds - REVEAL_START) / (BOOT_SECONDS - REVEAL_START);
  if (reveal <= 0) return;
  const radius = ease(reveal) * 1050;
  context.beginPath();
  context.arc(860, 300, radius, 0, TAU);
  context.globalCompositeOperation = "destination-out";
  context.fill();
  context.globalCompositeOperation = "source-over";
  context.strokeStyle = colors.accent;
  context.lineWidth = 26 * (1 - reveal);
  context.stroke();
}

/** Draws the stop: the page becomes a line, a dot and then nothing. */
export function drawStop(context, seconds, colors) {
  context.globalCompositeOperation = "source-over";
  context.clearRect(0, 0, WIDTH, HEIGHT);
  const fold = ease((seconds - 0.3) / 0.25);
  const shrink = ease((seconds - 0.55) / 0.25);
  const fade = 1 - ease((seconds - 0.85) / 0.4);

  // The page loses its coherence
  context.fillStyle = colors.accent;
  for (let i = 0; i < 26 * clamp(seconds / 0.3); i++) {
    const seed = i + Math.floor(seconds * 24) * 31;
    context.globalAlpha = 0.25 + noise(seed + 9) * 0.5;
    context.fillRect(noise(seed) * WIDTH - 200, noise(seed + 3) * HEIGHT, 500, 3 + noise(seed + 5) * 22);
  }
  context.globalAlpha = 1;
  if (fold === 0) return;
  const half = Math.max(2.5, (HEIGHT / 2) * (1 - fold));
  context.fillStyle = "#000";
  context.fillRect(0, 0, WIDTH, HEIGHT / 2 - half);
  context.fillRect(0, HEIGHT / 2 + half, WIDTH, HEIGHT);
  if (fold < 1) return;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const length = Math.max(5, (WIDTH / 2) * (1 - shrink));
  context.globalAlpha = fade;
  context.shadowColor = colors.accent;
  context.shadowBlur = 30;
  context.fillStyle = "#fff";
  context.beginPath();
  context.ellipse(WIDTH / 2, HEIGHT / 2, length, 4, 0, 0, TAU);
  context.fill();
  context.shadowBlur = 0;
  context.globalAlpha = 1;
}
