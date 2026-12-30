// ILI9341 display: keeps the pixels that the firmware sends over SPI.
//
// The firmware sends landscape coordinates, so the memory access setting (MADCTL) needs no
// handling here.

export const WIDTH = 320;
export const HEIGHT = 240;

// LovyanGFX fills an area with a transfer of 12 bytes and then transfers of up to 256 bytes that
// repeat the 64-byte buffer of the SPI controller. The emulator reports only the buffer.
const FILL_START = 12;
const SPI_BUFFER = 64;
const FILL_BLOCK = 256;

const CASET = 0x2a;
const RASET = 0x2b;
const RAMWR = 0x2c;
const RAMRD = 0x2e;

export class Ili9341 {
  constructor() {
    this.pixels = new Uint16Array(WIDTH * HEIGHT);
    this.changed = true;
    this.command = 0;
    this.args = [];
    this.columns = [0, WIDTH - 1];
    this.rows = [0, HEIGHT - 1];
    this.rewind();
  }

  /** Handles the bytes that the chip sends. `isData` is the level of the D/C pin. */
  write(bytes, isData) {
    for (const byte of bytes) {
      if (!isData) this.startCommand(byte);
      else if (this.command === RAMWR) this.pixelByte(byte);
      else this.argument(byte);
    }
    if (isData && this.command === RAMWR) this.completeFill(bytes);
  }

  /** Repeats the buffer up to the real length of a transfer that is part of a fill. */
  completeFill(bytes) {
    let length = bytes.length;
    if (this.filling && length === SPI_BUFFER) {
      length = this.remaining % FILL_BLOCK || FILL_BLOCK;
      for (let i = SPI_BUFFER; i < length; i++) this.pixelByte(bytes[i % SPI_BUFFER]);
    }
    this.filling ||= length === FILL_START;
    this.remaining -= length;
  }

  /** Returns the bytes that the chip reads: one dummy byte, then three bytes per pixel. */
  read(length) {
    const reply = new Uint8Array(length);
    if (this.command !== RAMRD) return reply;
    for (let i = 0; i < length; i++) {
      if (this.readIndex >= 0) {
        const rgb565 = this.pixels[this.y * WIDTH + this.x];
        const channel = this.readIndex % 3;
        if (channel === 0) reply[i] = (rgb565 >> 8) & 0xf8;
        if (channel === 1) reply[i] = (rgb565 >> 3) & 0xfc;
        if (channel === 2) {
          reply[i] = (rgb565 << 3) & 0xf8;
          this.advance();
        }
      }
      this.readIndex++;
    }
    return reply;
  }

  startCommand(command) {
    this.command = command;
    this.args = [];
    if (command === RAMWR || command === RAMRD) this.rewind();
  }

  rewind() {
    this.x = this.columns[0];
    this.y = this.rows[0];
    this.highByte = -1;
    this.readIndex = -1;
    this.filling = false;
    this.remaining = 2 * (this.columns[1] - this.columns[0] + 1) * (this.rows[1] - this.rows[0] + 1);
  }

  argument(byte) {
    this.args.push(byte);
    if (this.args.length !== 4) return;
    const [a, b, c, d] = this.args;
    const range = [(a << 8) | b, (c << 8) | d];
    if (this.command === CASET) this.columns = range;
    if (this.command === RASET) this.rows = range;
  }

  pixelByte(byte) {
    if (this.highByte < 0) {
      this.highByte = byte;
      return;
    }
    if (this.x < WIDTH && this.y < HEIGHT) {
      this.pixels[this.y * WIDTH + this.x] = (this.highByte << 8) | byte;
      this.changed = true;
    }
    this.highByte = -1;
    this.advance();
  }

  advance() {
    if (++this.x <= this.columns[1]) return;
    this.x = this.columns[0];
    if (++this.y > this.rows[1]) this.y = this.rows[0];
  }
}
