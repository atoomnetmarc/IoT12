// Keeps the demo in the localStorage of the browser, so that a visitor can continue later:
// the settings partition (NVS) of the firmware and the state of the workbench.

const NVS_KEY = "iot12-nvs-2"; // Use another number when older settings do not fit
const STATE_KEY = "iot12-state-2"; // Use another number when an older state does not fit

function load(key, decode) {
  try {
    const saved = localStorage.getItem(key);
    return saved && decode(saved);
  } catch (error) {
    console.warn(`Cannot read ${key}`, error);
    return null;
  }
}

function save(key, text) {
  try {
    localStorage.setItem(key, text);
  } catch (error) {
    console.warn(`Cannot save ${key}`, error);
  }
}

/** The saved partition, or null when there is none. */
export const loadNvs = () => load(NVS_KEY, (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0)));
export const saveNvs = (nvs) => save(NVS_KEY, btoa(Array.from(nvs, (byte) => String.fromCharCode(byte)).join("")));

/** The saved state, or null when there is none. */
export const loadState = () => load(STATE_KEY, JSON.parse);
export const saveState = (state) => save(STATE_KEY, JSON.stringify(state));

export function clearStorage() {
  localStorage.removeItem(NVS_KEY);
  localStorage.removeItem(STATE_KEY);
}
