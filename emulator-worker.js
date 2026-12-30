// Runs the ESP32 emulator and the virtual board, so that the page stays responsive.
//
// Receives { firmware, version, nvs, heat } once, then the actions of the visitor (see ACTIONS) and
// { request, port } for a web request of the laptop.
// Posts { output } for serial output, { screen } for the display, { sound } for the speaker,
// { state } for the soldering iron, { heat } and { nvs } to continue with later,
// { online } when the web server is reachable and { error } when the emulator stops.

import init, { WasmEmulator } from "./emulator/pkg/esp_emu.js";
import { CosimPump } from "./emulator/cosim.js";
import { Board } from "./hardware/board.js";
import { WebBridge } from "./web-bridge.js";

const WIFI_SSID = "IoT12-demo"; // Same network as nvs.csv
const ONLINE_MESSAGE = "WiFi: connected to";
const CLOCK_INTERVAL_US = 10000;
const FRAME_INTERVAL_MS = 40;
const BATCH_INSTRUCTIONS = 20000;
const FAST_FORWARD_LIMIT_US = 8e6;
// From the partition table
const NVS_OFFSET = 0x9000;
const NVS_SIZE = 0x5000;
const SAVE_INTERVAL_MS = 1000;

let emulator;
let board;
let bridge;
let online = false;
let nextFrame = 0;
let savedNvs;
let nextSave = 0;

const postError = (error) => postMessage({ error: String(error?.message ?? error) });

const ACTIONS = {
  press: (position) => board.press(position),
  release: () => board.release(),
  shake: () => board.heat.shake(),
  cooling: (value) => { board.heat.cooling = value; },
  inCoffee: (value) => { board.heat.coffee.hasTip = value; },
  connected: (value) => { board.heat.connected = value; },
  supplyOn: (value) => { board.heat.supplyOn = value; },
  input: (text) => emulator?.uart_input(new TextEncoder().encode(text)),
};

function screenPixels() {
  const { pixels } = board.display;
  const rgba = new Uint8ClampedArray(pixels.length * 4);
  for (let i = 0; i < pixels.length; i++) {
    const rgb565 = pixels[i];
    rgba[i * 4] = ((rgb565 >> 11) * 255) / 31;
    rgba[i * 4 + 1] = (((rgb565 >> 5) & 63) * 255) / 63;
    rgba[i * 4 + 2] = ((rgb565 & 31) * 255) / 31;
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

function postFrame() {
  if (performance.now() < nextFrame) return;
  nextFrame = performance.now() + FRAME_INTERVAL_MS;
  const { heat, display, backlight } = board;
  const { celsius, bubbling } = heat.coffee;
  postMessage({
    state: { tip: heat.tipCelsius, heaterOn: heat.heaterOn, duty: heat.pid.output, backlight, coffee: { celsius, bubbling } },
  });
  if (!display.changed) return;
  display.changed = false;
  const screen = screenPixels();
  postMessage({ screen }, [screen.buffer]);
}

const readNvs = () => emulator.flash_state().slice(NVS_OFFSET, NVS_OFFSET + NVS_SIZE);

/** Posts the heat, and the settings when they differ from the last time. */
function postSaved() {
  if (performance.now() < nextSave) return;
  nextSave = performance.now() + SAVE_INTERVAL_MS;
  postMessage({ heat: board.heat.state });
  const nvs = readNvs();
  if (nvs.every((byte, i) => byte === savedNvs[i])) return;
  savedNvs = nvs;
  postMessage({ nvs });
}

function onOutput(output) {
  postMessage({ output });
  if (online || !output.includes(ONLINE_MESSAGE)) return;
  online = true;
  postMessage({ online });
}

function onBatch() {
  bridge.poll();
  postFrame();
  postSaved();
}

/** Runs the emulator at full speed until the web server is reachable. */
async function fastForward(pump) {
  while (!online && emulator.emulated_us() < FAST_FORWARD_LIMIT_US) {
    const pause = performance.now() + FRAME_INTERVAL_MS;
    while (performance.now() < pause) {
      const output = emulator.run_batch(BATCH_INSTRUCTIONS);
      pump.drain();
      if (output) onOutput(output);
    }
    onBatch();
    await new Promise((resolve) => setTimeout(resolve));
  }
}

async function run({ firmware, version, nvs, heat }) {
  board = new Board(version, (sound) => postMessage({ sound }));
  if (heat) board.heat.restore(heat);
  const flash = new Uint8Array(firmware);
  if (nvs) flash.set(nvs, NVS_OFFSET);
  await init();
  emulator = new WasmEmulator("esp32");
  emulator.load_default_rom();
  emulator.set_wifi_config(WIFI_SSID, "");
  emulator.load_firmware(flash);
  savedNvs = readNvs();
  bridge = new WebBridge(emulator);

  const pump = new CosimPump(emulator, { board }, CLOCK_INTERVAL_US);
  board.attach();
  await pump.waitForDevice();
  if (board.error) throw new Error(board.error);
  await fastForward(pump);
  pump.start(onOutput, postError, { onBatch, batchInstructions: BATCH_INSTRUCTIONS });
}

function onRequest({ request, port }) {
  const close = bridge.request(request, (message) => port.postMessage(message));
  port.onmessage = close; // The only message is a cancel
}

onmessage = ({ data }) => {
  if (data.firmware) run(data).catch(postError);
  else if (data.request) onRequest(data);
  else if (board) for (const [action, value] of Object.entries(data)) ACTIONS[action](value);
};
