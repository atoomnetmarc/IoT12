// Demo page: connects the workbench, the laptop and the emulated ESP32.

import { createBrowser, openWebUi } from "./laptop-browser.js";
import { Workbench } from "./scene/workbench.js";
import { clearStorage, loadNvs, loadState, saveNvs, saveState } from "./storage.js";

const CONSOLE_LINES = 400;
const INTRODUCTION_MS = 5000;
const SAVE_INTERVAL_MS = 1000;
const TOGGLES = ["xray", "sound", "console-toggle"];

const element = (id) => document.getElementById(id);
const statusElement = element("status");
const consoleElement = element("console");

let failed = false;
let heat = null; // The last state of the heat controller

function showError(text) {
  failed = true;
  statusElement.textContent = `The demo stopped: ${text}`;
  statusElement.className = "error";
}

function showHint(text) {
  element("hint").textContent = text;
  element("hint").hidden = !text;
}

function showOutput(text) {
  consoleElement.textContent = (consoleElement.textContent + text).split("\n").slice(-CONSOLE_LINES).join("\n");
  consoleElement.scrollTop = consoleElement.scrollHeight;
}

function showState(workbench, { tip, heaterOn, duty, backlight, coffee }) {
  workbench.device.setBacklight(backlight);
  workbench.iron.setTemperature(tip);
  Object.assign(workbench.mug, coffee);
  if (failed) return;
  const heater = heaterOn ? `heater ${Math.round(duty * 100)}%` : "heater off";
  statusElement.textContent = `End of the tip ${Math.round(tip)} °C, ${heater}${workbench.inCoffee ? `, coffee ${Math.round(coffee.celsius)} °C` : ""}`;
}

async function download(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`cannot load ${path} (HTTP ${response.status})`);
  return response;
}

function connectButtons(workbench, worker, saved) {
  let visited = Boolean(saved);
  const visit = () => { visited = true; };
  element("stage").addEventListener("pointerdown", visit, { once: true, capture: true });
  element("stage").addEventListener("wheel", visit, { once: true, capture: true });
  for (const button of document.querySelectorAll("[data-view]")) {
    button.onclick = () => {
      visit();
      workbench.flyTo(button.dataset.view);
    };
  }
  setTimeout(() => { if (!visited) workbench.flyTo("desk", 4); }, INTRODUCTION_MS);

  const toggle = (id, action) => {
    element(id).onclick = ({ currentTarget }) => {
      const on = currentTarget.getAttribute("aria-pressed") !== "true";
      currentTarget.setAttribute("aria-pressed", on);
      action(on);
    };
  };
  toggle("xray", (on) => workbench.device.setXray(on));
  toggle("sound", (on) => workbench.sound.setOn(on));
  toggle("console-toggle", (on) => { element("console-panel").hidden = !on; });
  for (const id of saved?.pressed ?? ["sound"]) element(id).click();

  const save = () => {
    if (!heat) return;
    const pressed = TOGGLES.filter((id) => element(id).getAttribute("aria-pressed") === "true");
    saveState({ heat, pressed, workbench: workbench.state });
  };
  setInterval(save, SAVE_INTERVAL_MS);
  addEventListener("pagehide", save);
  element("reset").onclick = () => {
    worker.terminate();
    heat = null; // So that nothing saves the state again
    clearStorage();
    location.reload();
  };
  element("command-form").onsubmit = (event) => {
    event.preventDefault();
    worker.postMessage({ input: `${element("command").value}\r` });
    element("command").value = "";
  };
}

async function start() {
  const worker = new Worker("emulator-worker.js", { type: "module" });
  const browser = createBrowser();
  const workbench = new Workbench(element("stage"), browser, (action) => worker.postMessage(action), showHint);

  worker.onerror = (event) => showError(event.message);
  worker.onmessage = ({ data }) => {
    if (data.error) showError(data.error);
    if (data.output) showOutput(data.output);
    if (data.screen) workbench.device.showScreen(data.screen);
    if (data.sound) workbench.sound.playPcm(data.sound);
    if (data.nvs) saveNvs(data.nvs);
    if (data.heat) heat = data.heat;
    if (data.state) showState(workbench, data.state);
    if (data.online) {
      openWebUi(browser, (request, port) => worker.postMessage({ request, port }, [port]))
        .catch((error) => showError(error.message));
    }
  };

  const [firmware, version] = await Promise.all([
    download("firmware.bin").then((response) => response.arrayBuffer()),
    download("version.txt").then((response) => response.text()),
    workbench.device.load(),
  ]);
  const saved = loadState();
  if (saved) workbench.restore(saved.workbench, saved.heat);
  worker.postMessage({ firmware, version, nvs: loadNvs(), heat: saved?.heat }, [firmware]);
  workbench.start();
  window.laptop = workbench.laptop;
  console.info(`Another laptop? Type: laptop.style = "clam". The styles are: ${workbench.laptop.styles.join(", ")}`);
  connectButtons(workbench, worker, saved);
}

start().catch((error) => showError(error.message));
