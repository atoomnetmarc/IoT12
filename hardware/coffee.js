// Coffee: takes the heat of a tip that is in it, until it boils.
//
// The heat capacity comes from the contents of the cup in scene/mug.js. The other values
// are estimates.

const ZERO_CELSIUS = 273.15;
const CAPACITY = 561; // J/K, 134 ml
const TIP_CONDUCTANCE = 0.6; // W/K between the tip and the coffee
const LOSS = 0.15; // W/K to the air
const FRESH = 85;
const ROOM = 21.5;
const BOILING_POINT = 100;
const FULL_POWER = 60; // W, gives the most bubbles

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

export class Coffee {
  constructor() {
    this.celsius = FRESH;
    this.hasTip = false;
    this.power = 0;
  }

  /** Returns the heat flow from the tip in W. Above the boiling point the heat makes steam. */
  absorb(tipK, seconds) {
    this.power = this.hasTip ? (tipK - ZERO_CELSIUS - this.celsius) * TIP_CONDUCTANCE : 0;
    const toAir = (this.celsius - ROOM) * LOSS;
    this.celsius = Math.min(BOILING_POINT, this.celsius + ((this.power - toAir) * seconds) / CAPACITY);
    return this.power;
  }

  /** From 0 for a calm surface to 1 for boiling at full power. */
  get bubbling() {
    const boiling = clamp((this.celsius - 92) / 7, 0, 1);
    return clamp(this.power / FULL_POWER, 0, 1) * (0.08 + 0.92 * boiling ** 2);
  }
}
