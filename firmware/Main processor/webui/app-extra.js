// IoT12 - live heater values, temperature unit, device details, Nerd stats tab and Display tab.
(function () {
  "use strict";

  const byId = (id) => document.getElementById(id);

  // The firmware sends the state name; the sentences live here.
  // Keep this table in sync with the HandleDiagnosis texts in the firmware.
  const HANDLE_TEXT = {
    OK: "Handle and tip are connected. Ready to heat.",
    NO_HANDLE: "No handle is connected. Connect the T12 handle to the station.",
    NO_TIP: "The T12 tip is not seated. Press the tip firmly into the handle.",
    SUPPLY_OFF: "The 24 V supply is off. Switch the 24 V supply on.",
    LOSS: "The heat controller is not responding. Check the link cable and the heat controller.",
  };
  const INTERRUPTS = [[31, "REBOOT"], [30, "GROUP_A"], [29, "GROUP_B"], [28, "LINK_TIMEOUT"]];
  const SHAKE_PHASES = ["ACTIVE", "RAMP", "STANDBY2", "EXPIRED"];
  const FLASH_MODES = ["QIO", "QOUT", "DIO", "DOUT", "FAST_READ", "SLOW_READ"];

  let state = {};
  let device = {};

  /* ---- Formats: each returns a function that reads the value and makes the text ---- */

  const known = (value) => value !== undefined && value !== null;
  const text = (get) => () => (known(get()) ? String(get()) : "--");
  const number = (get, digits, unit = "") => () => (Number.isFinite(get()) ? get().toFixed(digits) + unit : "--");
  const temperature = (get) => () =>
    Number.isFinite(get()) ? `${get().toFixed(state.unitDecimals ?? 1)} ${state.unitSymbol ?? ""}` : "--";
  const choice = (get, yes, no) => () => (known(get()) ? (get() ? yes : no) : "--");
  const hex = (value, digits) => "0x" + value.toString(16).padStart(digits, "0");

  const bytes = (get) => () => {
    const value = get();
    if (!Number.isFinite(value)) return "--";
    if (value < 1024) return value + " B";
    if (value < 1024 * 1024) return (value / 1024).toFixed(1) + " KiB";
    return (value / (1024 * 1024)).toFixed(2) + " MiB";
  };

  const duration = (get) => () => {
    if (!Number.isFinite(get())) return "--";
    const total = Math.floor(get());
    const pad = (value) => String(value).padStart(2, "0");
    return `${Math.floor(total / 86400)}d ${pad(Math.floor(total / 3600) % 24)}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
  };

  const interrupt = () => {
    if (!known(state.lastInt)) return "--";
    const names = INTERRUPTS.filter(([bit]) => state.lastInt & (1 << bit)).map(([, name]) => name);
    return [hex(state.lastInt, 8), names.join("|")].join(" ").trim();
  };

  /* ---- Values on the page: [label, text function] ---- */

  const LIVE = [
    ["Tip", temperature(() => state.tip)],
    ["Setpoint", temperature(() => state.set)],
    ["Heater", choice(() => state.heater, "ON", "OFF")],
    ["Duty", number(() => state.duty, 0, " %")],
    ["Current", number(() => state.current, 2, " A")],
    ["NTC", temperature(() => state.ntc)],
  ];

  const MEASUREMENTS = [
    ["Link", choice(() => state.linked, "OK", "LOST")],
    ["NTC voltage", number(() => state.ntc_v, 3, " V")],
    ["Thermocouple", number(() => state.tc_mv, 1, " mV")],
    ["VIN off", number(() => state.vin_off, 2, " V")],
    ["VIN on", number(() => state.vin_on, 2, " V")],
    ["Iron off", number(() => state.iron_off, 3, " A")],
    ["Iron on", number(() => state.iron_on, 3, " A")],
    ["R tip", number(() => state.rtip, 2, " ohm")],
    ["R supply", number(() => state.rsupply, 2, " ohm")],
  ];

  const NETWORK = [
    ["State", text(() => state.wifi)],
    ["SSID", () => state.ssid || "--"],
    ["RSSI", () => (state.connected ? state.rssi + " dBm" : "--")],
  ];

  const BUILD = [
    ["Git", text(() => device.git)],
    ["Build", text(() => device.build)],
    ["Board", text(() => device.board)],
  ];

  const NERD_STATS = {
    ESP32: [
      ["Total uptime", duration(() => state.total)],
      ["Boots", text(() => state.boots)],
      ["Reset reason", text(() => state.reset)],
      ["Heap min", bytes(() => state.minFreeHeap)],
      ["Heap max alloc", bytes(() => state.heap_max)],
      ["Heap size", bytes(() => state.heap_size)],
      ["Die temperature", temperature(() => state.die)],
      ["Chip", text(() => device.chip)],
      ["Chip revision", text(() => device.chipRevision)],
      ["Cores", text(() => device.cores)],
      ["CPU", number(() => device.cpuMhz, 0, " MHz")],
      ["SDK", text(() => device.sdk)],
      ["Flash", bytes(() => device.flashSize)],
      ["Flash speed", number(() => device.flashSpeed / 1e6, 0, " MHz")],
      ["Flash mode", text(() => FLASH_MODES[device.flashMode])],
      ["Sketch", bytes(() => device.sketchSize)],
      ["Free sketch", bytes(() => device.freeSketch)],
      ["Station MAC", text(() => device.mac)],
    ],
    SAMD21: [
      ["Uptime", duration(() => state.minionUptime)],
      ["Reset cause", text(() => state.minionReset)],
      ["Free RAM", bytes(() => state.minionFreeRam)],
      ["Sketch", bytes(() => device.minion?.sketchSize)],
      ["Free sketch", bytes(() => device.minion?.freeSketch)],
      ["Events", text(() => state.minionEvents)],
      ["Die temperature", temperature(() => state.minionDie)],
      ["VDD", number(() => state.minionVdd, 2, " V")],
      ["Board", text(() => device.minion?.board)],
      ["Build", text(() => device.minion?.build)],
      ["Firmware", text(() => device.minion?.version)],
      ["Serial", text(() => device.minion?.serial)],
      ["Const1", () => (known(device.minion?.const1) ? hex(device.minion.const1, 4) : "--")],
      ["Const2", number(() => device.minion?.const2, 6)],
    ],
    Link: [
      ["Age", number(() => state.linkAge, 0, " ms")],
      ["Heartbeats", text(() => state.heartbeats)],
      ["Errors", text(() => state.errors)],
      ["Rewrites", text(() => state.rewrites)],
      ["Forced off", text(() => state.forcedOff)],
      ["Last interrupt", interrupt],
      ["Compatible", choice(() => state.compatible, "yes", "no")],
      ["Timeout", number(() => device.minion?.linkTimeout, 0, " ms")],
    ],
    Heater: [
      ["Cycles", text(() => state.cycles)],
      ["ADC read", number(() => state.adcMs, 0, " ms")],
      ["PWM duty", text(() => state.pwmDuty)],
      ["PWM period", text(() => state.pwmPeriod)],
      ["P term", number(() => state.p, 4)],
      ["I term", number(() => state.i, 4)],
      ["D term", number(() => state.d, 4)],
      ["Heat factor", number(() => state.heatfactor, 4)],
      ["Kp", number(() => state.kp, 5)],
      ["Ki", number(() => state.ki, 5)],
      ["Kd", number(() => state.kd, 6)],
    ],
    Shake: [
      ["Voltage", number(() => state.shakeV, 3, " V")],
      ["Phase", text(() => SHAKE_PHASES[state.shakePhase])],
      ["Raw", choice(() => state.shakeRaw, "high", "low")],
      ["Debounced", choice(() => state.shakeDebounced, "high", "low")],
      ["Expired", choice(() => state.shakeExpired, "yes", "no")],
      ["Last motion", duration(() => state.shakeAge / 1000)],
    ],
    Config: [
      ["NTC pullup", number(() => device.minion?.ntcPullup, 0, " ohm")],
      ["Heater shunt", number(() => device.minion?.heaterShunt, 4, " ohm")],
      ["Gain divider", number(() => device.minion?.gainDivider, 5)],
      ["Gain temp", number(() => device.minion?.gainTemp, 2)],
      ["Gain current", number(() => device.minion?.gainCurrent, 2)],
      ["TC offset", number(() => device.minion?.thermocoupleOffset, 6, " V")],
      ["Standby 1", temperature(() => device.minion?.standby1)],
      ["Standby 2", temperature(() => device.minion?.standby2)],
      ["Shake stage 1", number(() => device.minion?.shakeStage1 / 1000, 0, " s")],
      ["Shake stage 2", number(() => device.minion?.shakeStage2 / 1000, 0, " s")],
      ["Shake off", number(() => device.minion?.shakeOff / 1000, 0, " s")],
    ],
  };

  const shown = []; // [element, text function]

  function valueCell(format) {
    const cell = document.createElement("dd");
    cell.textContent = "--";
    shown.push([cell, format]);
    return cell;
  }

  function label(name) {
    const term = document.createElement("dt");
    term.textContent = name;
    return term;
  }

  function rows(values) {
    const list = document.createElement("dl");
    list.className = "info-rows";
    for (const [name, format] of values) list.append(label(name), valueCell(format));
    return list;
  }

  function card(title, ...nodes) {
    const element = document.createElement("div");
    const heading = document.createElement("h2");
    heading.textContent = title;
    element.className = "card";
    element.append(heading, ...nodes);
    return element;
  }

  /** The nodes of a piece of HTML. */
  function html(source) {
    const template = document.createElement("template");
    template.innerHTML = source;
    return template.content;
  }

  function showValues() {
    for (const [cell, format] of shown) cell.textContent = format();
  }

  /* ---- Live data ---- */

  function loadDevice() {
    return fetch("/api/device")
      .then((response) => response.json())
      .then((data) => {
        device = data;
        showValues();
      })
      .catch(() => {}); // The placeholders stay
  }

  /** The fixed data changes only when a processor restarts or the unit changes. */
  function needsDevice(previous, next) {
    return next.uptime < previous.uptime || next.minionUptime < previous.minionUptime || next.unit !== previous.unit;
  }

  function applyState(next) {
    const reload = needsDevice(state, next);
    state = { ...next };
    showValues();
    byId("handle").textContent = HANDLE_TEXT[state.handle] ?? "--";
    byId("handle").classList.toggle("ok", state.handle === "OK");
    if (reload) {
      loadDevice();
      byId("unit").value = state.unit;
    }
  }

  /* ---- Temperature unit ---- */

  function loadUnits() {
    fetch("/api/unit")
      .then((response) => response.json())
      .then(({ active, units }) => {
        for (const common of [true, false]) {
          const group = document.createElement("optgroup");
          group.label = common ? "Common" : "Other";
          for (const unit of units.filter((unit) => unit.common === common)) {
            group.append(new Option(`${unit.name} (${unit.symbol})`, unit.id));
          }
          byId("unit").append(group);
        }
        byId("unit").value = active;
      });
  }

  function saveUnit() {
    fetch("/api/unit", { method: "POST", body: new URLSearchParams({ unit: byId("unit").value }) })
      .then((response) => DevicePortal.toast(response.ok ? "Unit saved" : "Save failed", !response.ok))
      .catch(() => DevicePortal.toast("Save failed", true));
  }

  /* ---- Screenshot ---- */

  /** The panel returns big-endian RGB565. */
  function drawRgb565(buffer, width, height) {
    const canvas = byId("screenshot");
    const pixels = new DataView(buffer);
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    const image = context.createImageData(width, height);
    for (let i = 0; i < width * height; i++) {
      const rgb = pixels.getUint16(i * 2);
      image.data.set([((rgb >> 11) & 0x1f) << 3, ((rgb >> 5) & 0x3f) << 2, (rgb & 0x1f) << 3, 255], i * 4);
    }
    context.putImageData(image, 0, 0);
    canvas.hidden = false;
    byId("screenshot-save").href = canvas.toDataURL("image/png");
    byId("screenshot-save").hidden = false;
  }

  async function capture() {
    const button = byId("screenshot-capture");
    button.disabled = true;
    try {
      const response = await fetch("/api/screenshot");
      if (!response.ok) throw new Error("server returned " + response.status);
      const width = Number(response.headers.get("X-Screenshot-Width"));
      const height = Number(response.headers.get("X-Screenshot-Height"));
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength < width * height * 2) throw new Error("incomplete data");
      drawRgb565(buffer, width, height);
    } catch (error) {
      DevicePortal.toast("Capture failed: " + error.message, true);
    } finally {
      button.disabled = false;
    }
  }

  /* ---- Page ---- */

  const hero = document.createElement("div");
  const values = document.createElement("dl");
  values.className = "values";
  for (const [name, format] of LIVE) {
    const tile = document.createElement("div");
    tile.append(label(name), valueCell(format));
    values.append(tile);
  }
  hero.append(html('<h2>Live</h2><p id="handle" role="status">--</p>'), values);
  DevicePortal.setHero(hero);

  DevicePortal.addCard(card("Measurements", rows(MEASUREMENTS)));
  DevicePortal.addCard(card("Network", rows(NETWORK)));
  DevicePortal.addCard(
    card("Temperature", html('<label for="unit">Temperature unit</label><select id="unit"></select>')),
  );
  DevicePortal.addCard(
    card(
      "Source",
      rows(BUILD),
      html(
        '<a class="btn" href="https://github.com/atoomnetmarc/IoT12" target="_blank" rel="noopener">GitHub repository</a> ' +
          '<a class="btn" href="api/source">Download source</a>',
      ),
    ),
  );
  byId("unit").addEventListener("change", saveUnit);

  DevicePortal.registerTab({
    id: "nerd",
    label: "Nerd stats",
    init: () => {
      for (const [title, values] of Object.entries(NERD_STATS)) byId("tab-nerd").append(card(title, rows(values)));
    },
    state: applyState,
  });

  DevicePortal.registerTab({
    id: "display",
    label: "Display",
    html:
      '<div class="card"><h2>Touchscreen</h2><canvas id="screenshot" hidden></canvas>' +
      '<button type="button" id="screenshot-capture" class="btn">Capture</button> ' +
      '<a id="screenshot-save" class="btn" download="iot12-display.png" hidden>Save PNG</a></div>',
    init: () => byId("screenshot-capture").addEventListener("click", capture),
  });

  loadDevice();
  loadUnits();
})();
