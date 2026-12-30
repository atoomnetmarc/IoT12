// Heat controller: a simulation of the SAMD21 board that heats the T12 tip.
//
// The registers, the PID gains, the standby stages and the interrupt are those of the heat
// controller firmware. The electrical values come from MEASUREMENTS.md. The heat
// capacities and the heat losses of the element and the tip are estimates.

import { Coffee } from "./coffee.js";

const ZERO_CELSIUS = 273.15;
const CYCLE_S = 0.2;
const LINK_TIMEOUT_S = 5;

const SUPPLY_OHM = 0.33;
const TIP_OHM = 7.95;
const SUPPLY_V = 24.13;
const HEATING_SHARE = 0.895; // The heater is off during the measurement of each cycle
const ELEMENT_CAPACITY = 1.3; // J/K, the heating element with the thermocouple
const TIP_CAPACITY = 1.7; // J/K, the copper tip
const CONDUCTANCE = 1.2; // W/K between the element and the tip
const CONVECTION = 0.018; // W/K in still air
const RADIATION = 1.5e-11; // W/K^4, a small oxidized surface
const THERMAL_STEPS = 20; // Per cycle, so that the calculation stays stable
const HANDLE_WARMTH = 0.006; // Share of the tip temperature that the NTC in the handle sees

const GAIN = { p: 0.01, i: 0.005, d: 0.0001 };
const PID_SAMPLE_S = 0.1; // The default of QuickPID, although a cycle takes longer
const PWM_PERIOD = 8639999;
const TARGET_RANGE_K = [ZERO_CELSIUS, 450 + ZERO_CELSIUS];

const INTERRUPT_REBOOT = 1 << 31;
const INTERRUPT_GROUP_A = 1 << 30;
const INTERRUPT_GROUP_B = 1 << 29;
const INTERRUPT_LINK_TIMEOUT = 1 << 28;

const PHASE = { active: 0, ramp: 1, standby: 2, expired: 3 };

// Thermocouple type C, from Thermocouple.h: millivolt per 50 degrees.
const THERMOCOUPLE_MV = [0, 0.698, 1.451, 2.25, 3.089, 3.962, 4.863, 5.788, 6.731, 7.688, 8.655, 9.629];

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

function thermocoupleVolt(celsius) {
  const position = clamp(celsius / 50, 0, THERMOCOUPLE_MV.length - 1.001);
  const index = Math.floor(position);
  const [low, high] = THERMOCOUPLE_MV.slice(index, index + 2);
  return (low + (position - index) * (high - low)) / 1000;
}

function encode(type, values) {
  const list = [values].flat();
  const bytes = new Uint8Array(list.length * type.size);
  const view = new DataView(bytes.buffer);
  list.forEach((value, i) => view[`set${type.name}`](i * type.size, value, true));
  return bytes;
}

const FLOAT = { name: "Float32", size: 4 };
const U32 = { name: "Uint32", size: 4 };
const U16 = { name: "Uint16", size: 2 };
const U8 = { name: "Uint8", size: 1 };

const text = (value) => Uint8Array.from({ length: 16 }, (_, i) => (i < 15 ? value.charCodeAt(i) || 0 : 0));

export class HeatController {
  /**
   * @param {string} version firmware version, must be equal to that of the main processor
   * @param {(level: boolean) => void} onInterrupt level of the interrupt line
   */
  constructor(version, onInterrupt) {
    this.version = version;
    this.onInterrupt = onInterrupt;
    this.now = 0;
    this.ambientK = 21.5 + ZERO_CELSIUS;
    this.elementK = this.ambientK; // The thermocouple measures this temperature
    this.tipK = this.ambientK; // Follows the element, because the tip has its own thermal mass
    this.cooling = 0; // Extra heat loss in W/K, for example from solder or a wet sponge
    this.coffee = new Coffee();
    this.connected = true;
    this.supplyOn = true;
    this.settings = {
      target: 320 + ZERO_CELSIUS,
      standby1: 250 + ZERO_CELSIUS,
      standby2: 150 + ZERO_CELSIUS,
      stage1Ms: 180000,
      stage2Ms: 600000,
      offMs: 900000,
      supplyGain: 0.04489,
      temperatureGain: 106.1,
      currentGain: 50.4,
      shunt: 0.005,
      pullUp: 10000,
      offset: 0.00004,
    };
    this.linkTimeoutMs = LINK_TIMEOUT_S * 1000;
    this.lastHeartbeat = 0;
    this.linkTimedOut = false;
    this.forcedOffCount = 0;
    this.heaterOn = false;
    this.lastMotion = 0;
    this.shaken = false;
    this.expired = false;
    this.cycles = 0;
    this.nextCycle = CYCLE_S;
    this.pid = { p: 0, i: 0, d: 0, sum: 0, output: 0, lastInput: this.elementK, lastError: 0 };
    this.ironCurrent = 0;
    this.supplyLoaded = 0;
    this.interrupts = 0;
    this.registers = this.registerMap();
    this.writers = this.writerMap();
    this.raise(INTERRUPT_REBOOT);
  }

  /** The state to continue with later. */
  get state() {
    const { elementK, tipK, heaterOn, expired, supplyOn, connected, pid, ironCurrent, supplyLoaded, idleMs } = this;
    return {
      elementK, tipK, heaterOn, expired, supplyOn, connected, pid, ironCurrent, supplyLoaded, idleMs,
      target: this.settings.target,
      coffee: this.coffee.celsius,
    };
  }

  restore({ idleMs, target, coffee, ...state }) {
    Object.assign(this, state);
    this.lastMotion = this.now - idleMs / 1000;
    this.settings.target = target;
    this.coffee.celsius = coffee;
  }

  /** The temperature of the end of the tip in degrees Celsius. */
  get tipCelsius() {
    return this.tipK - ZERO_CELSIUS;
  }

  /** The visitor moves the handle. */
  shake() {
    this.shaken = !this.shaken;
    if (!this.expired) this.lastMotion = this.now;
  }

  get handleK() {
    return this.ambientK + (this.tipK - this.ambientK) * HANDLE_WARMTH;
  }

  get idleMs() {
    return (this.now - this.lastMotion) * 1000;
  }

  get phase() {
    if (this.expired) return PHASE.expired;
    if (this.idleMs < this.settings.stage1Ms) return PHASE.active;
    return this.idleMs < this.settings.stage2Ms ? PHASE.ramp : PHASE.standby;
  }

  /** Setpoint after the standby stages. */
  get activeTarget() {
    const { target, standby1, standby2, stage1Ms, stage2Ms } = this.settings;
    if (this.phase === PHASE.active) return target;
    const first = Math.min(target, standby1);
    const second = Math.min(target, standby2);
    return first + (second - first) * clamp((this.idleMs - stage1Ms) / (stage2Ms - stage1Ms), 0, 1);
  }

  /** Advances the simulation to the emulated time `seconds`. */
  advance(seconds) {
    // The chip restarts: its clock starts again
    if (seconds < this.now) this.shiftClock(seconds - this.now);
    while (this.nextCycle <= seconds) {
      this.now = this.nextCycle;
      this.nextCycle += CYCLE_S;
      this.cycle();
    }
    this.now = seconds;
  }

  shiftClock(delta) {
    this.now += delta;
    this.nextCycle += delta;
    this.lastMotion += delta;
    this.lastHeartbeat += delta;
  }

  cycle() {
    if (!this.linkTimedOut && (this.now - this.lastHeartbeat) * 1000 > this.linkTimeoutMs) {
      this.linkTimedOut = true;
      this.forcedOffCount++;
      this.heaterOn = false;
      this.raise(INTERRUPT_LINK_TIMEOUT);
    }
    if (!this.expired && this.idleMs >= this.settings.offMs) this.expired = true;
    if (this.expired || !this.connected) this.heaterOn = false;

    this.computePid(this.heaterOn ? this.activeTarget : 0);
    const duty = this.heaterOn ? this.pid.output : 0;
    const heating = duty > 0 && this.supplyOn;
    const current = heating ? SUPPLY_V / (TIP_OHM + SUPPLY_OHM) : 0;
    if (duty > 0.2) {
      this.ironCurrent = current;
      this.supplyLoaded = current * TIP_OHM;
      this.raise(INTERRUPT_GROUP_B);
    }

    const power = current ** 2 * TIP_OHM * duty * HEATING_SHARE;
    for (let i = 0; i < THERMAL_STEPS; i++) this.heatFlow(power, CYCLE_S / THERMAL_STEPS);
    this.cycles++;
    this.raise(INTERRUPT_GROUP_A);
  }

  /** Moves heat from the element to the tip and from the tip to its surroundings. */
  heatFlow(power, seconds) {
    const toTip = (this.elementK - this.tipK) * CONDUCTANCE;
    const toAir = (this.tipK - this.ambientK) * (CONVECTION + this.cooling)
      + RADIATION * (this.tipK ** 4 - this.ambientK ** 4);
    const toCoffee = this.coffee.absorb(this.tipK, seconds);
    this.elementK += ((power - toTip) * seconds) / ELEMENT_CAPACITY;
    this.tipK += ((toTip - toAir - toCoffee) * seconds) / TIP_CAPACITY;
  }

  /** The calculation of QuickPID with the settings of the firmware. */
  computePid(target) {
    const { pid } = this;
    const error = target - this.elementK;
    const change = this.elementK - pid.lastInput;
    pid.p = GAIN.p * error;
    pid.i = GAIN.i * PID_SAMPLE_S * error;
    pid.d = (-GAIN.d * change) / PID_SAMPLE_S;
    // The condition anti-windup
    const windup = pid.p + GAIN.i * PID_SAMPLE_S * (pid.i + error);
    const errorChange = error - pid.lastError;
    if ((windup > 1 && errorChange > 0) || (windup < 0 && errorChange < 0)) pid.i = clamp(windup, -1, 1);
    pid.sum = clamp(pid.sum + pid.i, 0, 1);
    pid.output = clamp(pid.sum + pid.p + pid.d, 0, 1);
    pid.lastInput = this.elementK;
    pid.lastError = error;
  }

  raise(flag) {
    this.interrupts = (this.interrupts | flag) >>> 0;
    this.onInterrupt(true);
  }

  get thermocoupleV() {
    if (!this.connected) return this.supplyOn ? 0.029367 : 0.000708;
    return thermocoupleVolt((this.elementK - this.handleK) / 0.82);
  }

  get ntcV() {
    if (!this.connected) return 3.3227;
    const ratio = Math.exp(3950 * (1 / this.handleK - 1 / (25 + ZERO_CELSIUS)));
    return (3.3 * ratio) / (1 + ratio);
  }

  /**
   * Answers one I2C transaction: a register address, then optional data.
   * A long read comes in pieces; `continues` marks each piece after the first.
   */
  transaction(write, readLength, continues) {
    if (write.length > 0) this.selected = write[0];
    if (write.length > 1) {
      // The main processor sends the most significant byte first
      const data = write.slice(1).reverse();
      this.writers[this.selected]?.(new DataView(data.buffer, data.byteOffset, data.length));
    }
    if (readLength === 0) return new Uint8Array();
    if (!continues) this.unread = this.registers[this.selected]?.() ?? new Uint8Array();
    const reply = new Uint8Array(readLength).fill(0xff);
    reply.set(this.unread.subarray(0, readLength));
    this.unread = this.unread.subarray(readLength);
    return reply;
  }

  registerMap() {
    const { settings } = this;
    const float = (read) => () => encode(FLOAT, read());
    const u32 = (read) => () => encode(U32, read());
    const whenConnected = (read) => () => (this.connected ? read() : NaN);
    return {
      0x00: () => text(this.version),
      0x01: u32(() => [0x496f5431, 0x32000000, 0x44656d6f, 1]),
      0x02: u32(() => Math.max(0, this.now)),
      0x03: () => encode(U8, 1),
      0x04: u32(() => 18432),
      0x05: () => encode(U16, 3),
      0x06: () => text("simulation"),
      0x07: () => text("Browser demo"),
      0x08: u32(() => 98304),
      0x09: u32(() => 163840),
      0x10: () => {
        const flags = encode(U32, this.interrupts);
        this.interrupts = 0;
        this.onInterrupt(false);
        return flags;
      },
      0x11: () => {
        // Reading the heater state is the heartbeat of the link
        this.lastHeartbeat = this.now;
        this.linkTimedOut = false;
        return encode(U8, this.heaterOn ? 1 : 0);
      },
      0x12: u32(() => this.linkTimeoutMs),
      0x13: u32(() => this.forcedOffCount),
      0x40: float(whenConnected(() => this.elementK)),
      0x41: float(whenConnected(() => this.handleK)),
      0x42: float(() => (this.heaterOn ? this.pid.output * 99.4 : 0)),
      0x43: float(() => (this.supplyOn ? SUPPLY_V : -0.01)),
      0x44: float(() => this.ironCurrent),
      0x45: float(() => this.ntcV),
      0x46: float(() => this.thermocoupleV),
      0x48: float(() => this.supplyLoaded),
      0x49: float(() => 0.021),
      0x4a: float(() => this.ironCurrent),
      0x4b: float(() => (this.supplyLoaded ? TIP_OHM : NaN)),
      0x4c: float(() => (this.supplyLoaded ? SUPPLY_OHM : NaN)),
      0x50: u32(() => this.cycles),
      0x51: u32(() => 5),
      0x52: float(() => [this.pid.p, this.pid.i, this.pid.d, this.heaterOn ? this.pid.output : 0]),
      0x53: float(() => [GAIN.p, GAIN.i, GAIN.d, 0]),
      0x54: u32(() => [this.heaterOn ? this.pid.output * 0.994 * PWM_PERIOD : 0, PWM_PERIOD]),
      0x60: float(() => (this.shaken ? 3.3 : 0)),
      0x61: () => encode(U8, [this.phase, this.shaken ? 1 : 0, this.shaken ? 1 : 0, this.expired ? 1 : 0]),
      0x62: u32(() => Math.max(0, this.idleMs)),
      0x70: float(() => 31.2),
      0x71: float(() => 3.3),
      0x80: float(() => settings.target),
      0x90: float(() => settings.pullUp),
      0x91: float(() => settings.shunt),
      0x92: float(() => settings.offset),
      0x93: float(() => settings.standby1),
      0x94: float(() => settings.standby2),
      0x95: float(() => settings.stage1Ms),
      0x96: float(() => settings.stage2Ms),
      0x97: float(() => settings.offMs),
      0xa0: float(() => settings.supplyGain),
      0xa1: float(() => settings.temperatureGain),
      0xa2: float(() => settings.currentGain),
      0xf8: () => encode(U16, 0x1234),
      0xf9: float(() => Math.PI),
    };
  }

  writerMap() {
    const setting = (name) => (view) => { this.settings[name] = view.getFloat32(0, true); };
    return {
      0x11: (view) => this.setHeater(view.getUint8(0) === 1),
      0x12: (view) => { this.linkTimeoutMs = Math.max(100, view.getUint32(0, true)); },
      0x80: (view) => { this.settings.target = clamp(view.getFloat32(0, true), ...TARGET_RANGE_K); },
      0x90: setting("pullUp"),
      0x91: setting("shunt"),
      0xa0: setting("supplyGain"),
      0xa1: setting("temperatureGain"),
      0xa2: setting("currentGain"),
    };
  }

  setHeater(on) {
    if (on && !this.heaterOn) {
      this.expired = false;
      this.lastMotion = this.now;
      this.supplyLoaded = 0;
    }
    this.heaterOn = on;
  }
}
