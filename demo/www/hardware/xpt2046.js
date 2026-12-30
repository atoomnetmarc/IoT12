// XPT2046 touch controller: answers the position that the visitor touches.

import { HEIGHT, WIDTH } from "./ili9341.js";

const START_BIT = 0x80;
const CHANNEL = { y: 1, z1: 3, z2: 4, x: 5 };

// Raw values at the corners of the panel, the same as in display.cpp: [x, y].
const BOTTOM_LEFT = [120, 3600];
const BOTTOM_RIGHT = [210, 170];
const TOP_LEFT = [3860, 3645];
const TOP_RIGHT = [3900, 175];

/** Raw values for a position on the landscape screen. */
function rawPosition({ x, y }) {
  const u = x / (WIDTH - 1);
  const v = y / (HEIGHT - 1);
  return [0, 1].map((axis) => {
    const top = TOP_LEFT[axis] + u * (TOP_RIGHT[axis] - TOP_LEFT[axis]);
    const bottom = BOTTOM_LEFT[axis] + u * (BOTTOM_RIGHT[axis] - BOTTOM_LEFT[axis]);
    return Math.round(top + v * (bottom - top));
  });
}

export class Xpt2046 {
  constructor() {
    this.pending = 0;
    this.release();
  }

  press(position) {
    const [x, y] = rawPosition(position);
    this.values = { [CHANNEL.x]: x, [CHANNEL.y]: y, [CHANNEL.z1]: 2000, [CHANNEL.z2]: 2200 };
  }

  release() {
    this.values = { [CHANNEL.z1]: 0, [CHANNEL.z2]: 4095 };
  }

  /** Full duplex: each command byte sets the 12-bit answer in the two bytes after it. */
  transfer(bytes, length) {
    return Uint8Array.from({ length }, (_, i) => {
      const out = (this.pending >> 8) & 0xff;
      this.pending = (this.pending << 8) & 0xffff;
      const byte = bytes[i] ?? 0;
      if (byte & START_BIT) this.pending = (this.values[(byte >> 4) & 7] ?? 0) << 3;
      return out;
    });
  }
}
