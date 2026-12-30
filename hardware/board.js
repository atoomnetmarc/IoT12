// The board around the ESP32: display, touch controller and heat controller.
//
// The board talks to the emulator with the co-simulation messages of esp-emu
// (proto/esp_cosim.proto in the esp-emulator repository). It runs in the same thread as the
// emulator and has the interface of a MessagePort, so each answer is immediate.

import protobuf from "../emulator/vendor/esp_cosim_pb.js";
import { unpackFrame } from "../emulator/cosim.js";
import { HeatController } from "./heat-controller.js";
import { Ili9341 } from "./ili9341.js";
import { Xpt2046 } from "./xpt2046.js";

const { BusOp, EmulatorMessage, ProtoVersion } = protobuf.esp_cosim.v1;

// Same pins as display.cpp and config.h
const PIN = {
  tftCs: 15, tftDc: 2, sclk: 18, miso: 19, mosi: 23, backlight: 32,
  touchCs: 5, touchIrq: 34, sda: 21, scl: 22, heatInterrupt: 35,
  i2sClock: 25, i2sWord: 26, i2sData: 27,
};
const HEAT_CONTROLLER_ADDRESS = 0x2a;

const pinMask = (...pins) => pins.reduce((mask, pin) => mask + 2 ** pin, 0);

export class Board {
  /**
   * @param {string} firmwareVersion
   * @param {(sound: { pcm: Uint8Array, sampleRate: number, channels: number }) => void} onSound samples for the amplifier
   */
  constructor(firmwareVersion, onSound) {
    this.onSound = onSound;
    this.onmessage = null;
    this.timeNs = 0;
    this.levels = {};
    this.error = null;
    this.backlight = 0;
    this.display = new Ili9341();
    this.touch = new Xpt2046();
    this.heat = new HeatController(firmwareVersion, (level) => this.drive(PIN.heatInterrupt, level));
  }

  /** Registers the board. Call this when the emulator listens. */
  attach() {
    const bus = { clkPin: PIN.sclk, mosiPin: PIN.mosi, misoPin: PIN.miso };
    this.send({
      register: {
        protoVersion: ProtoVersion.PROTO_VERSION_CURRENT,
        name: "iot12-board",
        claims: [
          { spi: { csPin: PIN.tftCs, ...bus } },
          { spi: { csPin: PIN.touchCs, ...bus } },
          { i2c: { addr: HEAT_CONTROLLER_ADDRESS, sclPin: PIN.scl, sdaPin: PIN.sda } },
          { i2s: { bclkPin: PIN.i2sClock, wsPin: PIN.i2sWord, doutPin: PIN.i2sData } },
          { gpio: { drivePins: pinMask(PIN.touchIrq, PIN.heatInterrupt), pwmPins: pinMask(PIN.backlight) } },
        ],
      },
    });
    this.release();
    this.drive(PIN.heatInterrupt, true);
  }

  press(position) {
    this.touch.press(position);
    this.drive(PIN.touchIrq, false);
  }

  release() {
    this.touch.release();
    this.drive(PIN.touchIrq, true);
  }

  drive(pin, level) {
    this.levels[pin] = level;
    if (this.onmessage) this.send({ simTimeNs: this.timeNs, gpioDrive: { pin, level } });
  }

  send(message) {
    const bytes = Uint8Array.from(EmulatorMessage.encode(EmulatorMessage.create(message)).finish());
    this.onmessage({ data: bytes.buffer });
  }

  /** Receives a message of the emulator; the name comes from the MessagePort interface. */
  postMessage(frame) {
    const message = EmulatorMessage.decode(unpackFrame(new Uint8Array(frame)).payload);
    if (message.simTimeNs) this.timeNs = Number(message.simTimeNs);
    if (message.busRequest?.spi) this.onSpi(message.busRequest);
    else if (message.busRequest?.i2c) this.onI2c(message.busRequest);
    else if (message.clockSync) this.heat.advance(this.timeNs / 1e9);
    else if (message.pwmState) this.onPwm(message.pwmState);
    else if (message.i2sFormat) this.soundFormat = message.i2sFormat;
    else if (message.i2sOut) this.onI2s(message.i2sOut.pcm);
    else if (message.chipReset) this.onReset();
    else if (message.registerAck?.accepted === false) this.error = message.registerAck.rejectReason;
  }

  close() {}

  onReset() {
    this.timeNs = 0;
    for (const [pin, level] of Object.entries(this.levels)) this.drive(Number(pin), level);
  }

  onPwm({ periodNs, highNs }) {
    this.backlight = Number(periodNs) ? Number(highNs) / Number(periodNs) : 0;
  }

  /** The I2S bus always runs; only sound goes to the amplifier. */
  onI2s(pcm) {
    if (!this.soundFormat || pcm.every((byte) => byte === 0)) return;
    const { sampleRateHz: sampleRate, channels } = this.soundFormat;
    this.onSound({ pcm: Uint8Array.from(pcm), sampleRate, channels });
  }

  onSpi({ correlationId, spi }) {
    const levels = BigInt(spi.pinLevels.toString());
    const isHigh = (pin) => Boolean((levels >> BigInt(pin)) & 1n);
    let data;
    if (!isHigh(PIN.touchCs)) {
      data = this.touch.transfer(spi.tx, Math.max(spi.rxLen, spi.tx.length));
    } else {
      // A read that is not a full-duplex transfer has no bytes of the chip
      if (!spi.rxLen || !isHigh(PIN.tftDc)) this.display.write(spi.tx, isHigh(PIN.tftDc));
      data = this.display.read(spi.rxLen);
    }
    if (spi.rxLen) this.reply(correlationId, BusOp.BUS_OP_SPI, data);
  }

  onI2c({ correlationId, i2c }) {
    const data = this.heat.transaction(new Uint8Array(i2c.write), i2c.readLen, i2c.continues);
    this.reply(correlationId, BusOp.BUS_OP_I2C, data);
  }

  reply(correlationId, op, data) {
    this.send({ busReply: { correlationId, ack: true, data, op } });
  }
}
