// The circuit board to solder, with a 9 volt battery and a spool of solder.
//
// Each column is a circuit: battery plus, resistor, LED, battery minus. The LEDs are on the board;
// the visitor solders both ends of each resistor. When the pad and the tip are above the melting
// point, the solder flows. Too much heat loosens the pad.
//
// 470 ohm gives (9 V - 2 V) / 470 ohm = 15 mA for a red LED.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Cable } from "./cable.js";
import { canvasTexture } from "./texture.js";

const MELTING_POINT = 183;

const BOARD = { width: 9, depth: 6, thickness: 0.16, position: new THREE.Vector3(6, 1.1, 21) };
const SURFACE = BOARD.thickness / 2;
const PIXELS = 100; // Per centimetre of the board
const COLUMNS = 6;
const columnX = (column) => (column - 2.5) * 1.22 + 0.4;
const ROW = { plus: -2.35, padA: -1.6, padB: 0.2, anode: 1.25, cathode: 1.55, minus: 2.2 }; // z on the board
const TERMINAL = { x: -3.65, plus: -0.55, minus: 0.05 };
const LED_COLORS = [0xff4a3d, 0xffa02e, 0xffe14d, 0x4dff88, 0x45b8ff, 0xb56bff];
const LED_OFF = new THREE.Color(0xf4f1ea);
const RESISTOR_BANDS = [0xf2c81b, 0x7a3fa0, 0x6b3a1c, 0xc9a13b]; // 470 ohm, 5%

const PAD_RADIUS = 0.3;
const REACH = 0.55;
const PAD_WARMING = 1.6; // Share per second of the difference with the tip
const FLOW_TIME = 0.8;
const DAMAGE_POINT = 345; // Degrees Celsius of the pad
const DAMAGE_TIME = 3;
const NEW_BOARD_DELAY = 9;

const SPOOL_POSITION = new THREE.Vector3(24.5, 0, 12);
const BATTERY_POSITION = new THREE.Vector3(-3.8, 1, 21.5);
const CLIP = { connected: 2.55, loose: 3.7 }; // x from the middle of the battery

const metal = (color, roughness = 0.3) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.9 });
const plastic = (color, roughness = 0.5) => new THREE.MeshStandardMaterial({ color, roughness });

/** The copper tracks below the green lacquer, with the white print. */
function drawBoard(context) {
  const { width, depth } = BOARD;
  const px = (x) => (x + width / 2) * PIXELS;
  const py = (z) => (z + depth / 2) * PIXELS;
  const track = (thickness, ...points) => {
    context.lineWidth = thickness;
    context.beginPath();
    for (const [x, z] of points) context.lineTo(px(x), py(z));
    context.stroke();
  };
  context.fillStyle = "#0c5230";
  context.fillRect(0, 0, width * PIXELS, depth * PIXELS);
  context.strokeStyle = "#23834f";
  context.lineJoin = context.lineCap = "round";
  const last = columnX(COLUMNS - 1);
  track(26, [TERMINAL.x, TERMINAL.plus], [TERMINAL.x, ROW.plus + 0.4], [TERMINAL.x + 0.4, ROW.plus], [last, ROW.plus]);
  track(26, [TERMINAL.x, TERMINAL.minus], [TERMINAL.x, ROW.minus - 0.4], [TERMINAL.x + 0.4, ROW.minus], [last, ROW.minus]);

  context.fillStyle = context.strokeStyle = "#e9efe9";
  context.textAlign = "center";
  for (let column = 0; column < COLUMNS; column++) {
    const x = columnX(column);
    context.strokeStyle = "#23834f";
    track(14, [x, ROW.plus], [x, ROW.padA]);
    track(14, [x, ROW.padB], [x, ROW.anode]);
    track(14, [x, ROW.cathode], [x, ROW.minus]);
    context.strokeStyle = "#e9efe9";
    context.lineWidth = 3;
    context.strokeRect(px(x) - 17, py(-1.08), 34, 76);
    context.beginPath();
    context.arc(px(x), py((ROW.anode + ROW.cathode) / 2), 33, 0, Math.PI * 2);
    context.stroke();
    context.font = "600 20px system-ui";
    context.fillText(`R${column + 1}`, px(x + 0.5), py(-0.72));
    context.fillText("470", px(x + 0.5), py(-0.45));
    context.fillText(`D${column + 1}`, px(x + 0.58), py(1.47));
  }
  context.font = "700 24px system-ui";
  context.fillText("+", px(TERMINAL.x + 0.62), py(TERMINAL.plus + 0.08));
  context.fillText("-", px(TERMINAL.x + 0.62), py(TERMINAL.minus + 0.08));
  context.fillText("9V", px(TERMINAL.x + 0.05), py(-1.05));
  context.font = "600 26px system-ui";
  context.fillText("LED PRACTICE BOARD", px(0.4), py(2.68));
}

function cylinder(radius, length, material, segments = 18) {
  return new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, segments), material);
}

/** A resistor with bent legs. Its origin is on the board, halfway between its pads. */
function resistor(length) {
  const group = new THREE.Group();
  const beige = plastic(0xd9bd8b, 0.6);
  const steel = metal(0xc9ccd1);
  const height = 0.2;
  const along = (mesh, z) => {
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(0, height, z);
    group.add(mesh);
  };
  along(cylinder(0.1, 0.6, beige), 0);
  for (const side of [-1, 1]) {
    along(cylinder(0.135, 0.16, beige), side * 0.27);
    along(cylinder(0.03, length / 2 - 0.3, steel, 8), side * (length / 4 + 0.15));
    const leg = cylinder(0.03, height, steel, 8);
    leg.position.set(0, height / 2, (side * length) / 2);
    group.add(leg);
  }
  [-0.27, -0.1, 0.04, 0.27].forEach((z, i) => along(cylinder(i % 3 ? 0.103 : 0.138, 0.06, plastic(RESISTOR_BANDS[i])), z));
  return group;
}

export class Workpiece {
  /** @param {Sound} sound */
  constructor(sound) {
    this.sound = sound;
    this.group = new THREE.Group();
    this.hasBattery = false;
    this.doneTime = 0;
    this.createBoard();
    this.createPads();
    this.createLeds();
    // The pointer goes through the parts to the board
    this.board.traverse((part) => { if (part !== this.board) part.raycast = () => {}; });
    this.createBattery();
    this.createSpool();
  }

  createBoard() {
    const { width, depth, thickness, position } = BOARD;
    const texture = canvasTexture(width * PIXELS, depth * PIXELS, drawBoard);
    texture.redraw();
    const edge = plastic(0x0f5a34, 0.4);
    const face = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.35 });
    this.board = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, depth), [edge, edge, face, edge, edge, edge]);
    this.board.position.copy(position);
    this.board.castShadow = this.board.receiveShadow = true;

    const clampMaterial = plastic(0x9a3b1f);
    for (const side of [-1, 1]) {
      const clamp = new THREE.Mesh(new RoundedBoxGeometry(1, 1.5, depth + 1, 3, 0.2), clampMaterial);
      clamp.position.set(position.x + side * (width / 2 + 0.2), 0.75, position.z);
      clamp.castShadow = clamp.receiveShadow = true;
      this.group.add(clamp);
    }

    const terminal = new THREE.Mesh(new RoundedBoxGeometry(0.75, 0.75, 1.3, 3, 0.06), plastic(0x2f8f4e));
    terminal.position.set(TERMINAL.x, SURFACE + 0.37, (TERMINAL.plus + TERMINAL.minus) / 2);
    this.board.add(terminal);
    for (const z of [TERMINAL.plus, TERMINAL.minus]) {
      const screw = cylinder(0.17, 0.06, metal(0xc9ccd1));
      screw.position.set(TERMINAL.x, SURFACE + 0.75, z);
      this.board.add(screw);
    }
    this.group.add(this.board);
  }

  createPads() {
    const joint = [[PAD_RADIUS, 0], [0.22, 0.06], [0.13, 0.17], [0.08, 0.27], [0, 0.3]].map(([r, y]) => new THREE.Vector2(r, y));
    const solderMaterial = new THREE.MeshStandardMaterial({ color: 0xe4e7ea, roughness: 0.12, metalness: 1 });
    this.pads = [];
    for (let column = 0; column < COLUMNS; column++) {
      const part = resistor(ROW.padB - ROW.padA);
      part.position.set(columnX(column), SURFACE, (ROW.padA + ROW.padB) / 2);
      part.traverse((mesh) => { mesh.castShadow = true; });
      this.board.add(part);
      for (const z of [ROW.padA, ROW.padB]) {
        const pad = new THREE.Group();
        pad.position.set(columnX(column), SURFACE, z);
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(PAD_RADIUS, PAD_RADIUS, 0.02, 24), metal(0xd9a441));
        const burn = new THREE.Mesh(
          new THREE.CircleGeometry(PAD_RADIUS * 1.9, 24),
          new THREE.MeshBasicMaterial({ color: 0x120a05, transparent: true, opacity: 0, depthWrite: false }),
        );
        burn.rotation.x = -Math.PI / 2;
        burn.position.copy(pad.position).y += 0.004;
        const solder = new THREE.Mesh(new THREE.LatheGeometry(joint, 24), solderMaterial);
        solder.scale.setScalar(0.001);
        pad.add(ring, solder);
        this.board.add(burn, pad);
        this.pads.push({ pad, ring, burn, solder, column, temperature: 20, amount: 0, damage: 0 });
      }
    }
  }

  createLeds() {
    const shape = [[0, 0.72], [0.12, 0.69], [0.2, 0.6], [0.24, 0.46], [0.24, 0.1], [0.29, 0.1], [0.29, 0], [0, 0]]
      .reverse().map(([r, y]) => new THREE.Vector2(r, y));
    const halo = canvasTexture(64, 64, (context) => {
      const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, "#ffffffff");
      gradient.addColorStop(0.3, "#ffffff66");
      gradient.addColorStop(1, "#ffffff00");
      context.fillStyle = gradient;
      context.fillRect(0, 0, 64, 64);
    });
    halo.redraw();
    this.leds = LED_COLORS.map((color, column) => {
      const lens = new THREE.MeshStandardMaterial({
        roughness: 0.15, transparent: true, opacity: 0.88, emissive: color, emissiveIntensity: 0,
      });
      const led = new THREE.Mesh(new THREE.LatheGeometry(shape, 28), lens);
      led.position.set(columnX(column), SURFACE + 0.02, (ROW.anode + ROW.cathode) / 2);
      led.castShadow = true;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: halo, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      }));
      glow.scale.setScalar(2.2);
      glow.position.y = 0.45;
      led.add(glow);
      this.board.add(led);
      return { lens, glow, color: new THREE.Color(color) };
    });
  }

  createBattery() {
    const label = canvasTexture(512, 280, (context) => {
      context.fillStyle = "#1c3f8f";
      context.fillRect(0, 0, 512, 280);
      context.fillStyle = "#f4c21d";
      context.fillRect(380, 0, 132, 280);
      context.fillStyle = "#ffffff";
      context.font = "800 150px system-ui";
      context.fillText("9V", 40, 190);
      context.fillStyle = "#1c3f8f";
      context.font = "800 60px system-ui";
      context.fillText("+", 425, 100);
      context.fillText("-", 432, 220);
    });
    label.redraw();
    const side = plastic(0x1c3f8f, 0.4);
    const top = new THREE.MeshStandardMaterial({ map: label, roughness: 0.4 });
    this.battery = new THREE.Group();
    this.battery.position.copy(BATTERY_POSITION);
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.7, 2.6), [plastic(0x202226), side, top, side, side, side]);
    this.battery.add(body);
    for (const [z, radius] of [[-0.64, 0.28], [0.64, 0.36]]) {
      const contact = cylinder(radius, 0.3, metal(0xc9ccd1));
      contact.rotation.z = Math.PI / 2;
      contact.position.set(2.4, 0, z);
      this.battery.add(contact);
    }
    this.clip = new THREE.Mesh(new RoundedBoxGeometry(0.5, 1.4, 2.4, 3, 0.15), plastic(0x17181b, 0.7));
    this.clip.position.x = CLIP.loose;
    this.battery.add(this.clip);
    this.battery.traverse((mesh) => { mesh.castShadow = mesh.receiveShadow = true; });
    this.wires = [
      { cable: new Cable(0.07, 0xc22a20), z: -0.5, terminal: TERMINAL.plus },
      { cable: new Cable(0.07, 0x1b1c1f), z: 0.5, terminal: TERMINAL.minus },
    ];
    this.group.add(this.battery, ...this.wires.map(({ cable }) => cable.mesh));
    this.layWires();
  }

  /** Lays the wires from the clip to the terminal on the board. */
  layWires() {
    const clip = this.clip.position.clone().add(BATTERY_POSITION);
    for (const { cable, z, terminal } of this.wires) {
      const end = new THREE.Vector3(TERMINAL.x - 0.3, SURFACE + 0.3, terminal).add(BOARD.position);
      const start = clip.clone().add(new THREE.Vector3(0.2, 0, z));
      cable.lay([
        start,
        start.clone().add(new THREE.Vector3(0.9, 0.1, 0)),
        end.clone().add(new THREE.Vector3(-1.9, 0.75, 0.5)),
        end.clone().add(new THREE.Vector3(-0.7, 0.45, 0)),
        end,
      ]);
    }
  }

  createSpool() {
    const blue = plastic(0x2557a7);
    const tin = metal(0xc2c6ca, 0.35);
    const spool = new THREE.Group();
    for (const height of [0.12, 3.4]) {
      const flange = cylinder(2.4, 0.24, blue, 40);
      flange.position.y = height;
      spool.add(flange);
    }
    const winding = cylinder(1.8, 3.1, tin, 40);
    winding.position.y = 1.75;
    spool.add(winding);
    spool.position.copy(SPOOL_POSITION);
    spool.traverse((mesh) => { mesh.castShadow = mesh.receiveShadow = true; });
    this.group.add(spool);

    this.wire = new THREE.Mesh(new THREE.BufferGeometry(), tin);
    this.wire.frustumCulled = false;
    this.group.add(this.wire);
  }

  /** Leads the solder wire from the spool to a pad. */
  showWire(place) {
    this.wire.visible = Boolean(place);
    if (!place) return;
    const start = SPOOL_POSITION.clone().add(new THREE.Vector3(-1.75, 2.4, 0.4));
    const middle = start.clone().lerp(place, 0.55).add(new THREE.Vector3(0, 3.2, 0));
    const end = place.clone().add(new THREE.Vector3(0.16, 0.14, 0));
    this.wire.geometry.dispose();
    this.wire.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(start, middle, end), 40, 0.05, 6);
  }

  setBattery(connected) {
    this.hasBattery = connected;
  }

  moveClip(seconds) {
    const step = ((this.hasBattery ? CLIP.connected : CLIP.loose) - this.clip.position.x) * Math.min(1, seconds * 10);
    if (Math.abs(step) < 1e-4) return;
    this.clip.position.x += step;
    this.layWires();
  }

  /**
   * Heats the pad under the tip. `tip` is null when nobody holds the iron.
   * Returns { contact, melts, message }.
   */
  update(seconds, tip, temperature, smoke) {
    const place = new THREE.Vector3();
    let touched = null;
    for (const item of this.pads) {
      item.pad.getWorldPosition(place);
      const contact = tip && !touched && place.distanceTo(tip) < REACH;
      if (contact) touched = { item, place: place.clone() };
      const surroundings = contact ? temperature : 20;
      item.temperature += (surroundings - item.temperature) * Math.min(1, seconds * (contact ? PAD_WARMING : 0.5));
    }

    if (touched) this.damagePad(seconds, touched, smoke);
    const accepts = touched && !this.isLoose(touched.item);
    const melts = Boolean(accepts && touched.item.temperature > MELTING_POINT);
    if (melts && touched.item.amount < 1) {
      touched.item.amount = Math.min(1, touched.item.amount + seconds / FLOW_TIME);
      this.showPad(touched.item);
      if (Math.random() < seconds * 40) {
        smoke.puff(touched.place, { density: 0.24, size: 1, life: 2.2, rise: 5.5, spread: 0.7 });
      }
    }
    this.showWire(accepts && touched.item.amount < 1 ? touched.place : null);
    this.moveClip(seconds);
    this.updateLeds();
    this.replaceWhenDone(seconds);
    return { contact: Boolean(touched), melts, message: this.message(touched?.item, temperature) };
  }

  /** The temperature of the pad at a point, or undefined when there is no pad. */
  temperatureAt(point) {
    const place = new THREE.Vector3();
    return this.pads.find(({ pad }) => pad.getWorldPosition(place).distanceTo(point) < REACH)?.temperature;
  }

  isLoose({ damage }) {
    return damage >= 1;
  }

  /** Too much heat burns the board around the pad, until the pad comes loose. */
  damagePad(seconds, { item, place }, smoke) {
    if (item.temperature < DAMAGE_POINT || this.isLoose(item)) return;
    item.damage += seconds / DAMAGE_TIME;
    this.showPad(item);
    if (Math.random() < seconds * 30) smoke.puff(place, { density: 0.35, size: 1.2, life: 2.5, rise: 6, spread: 0.8 });
    if (this.isLoose(item)) this.sound.crack();
  }

  showPad(item) {
    const { pad, ring, burn, solder, amount } = item;
    const damage = Math.min(1, item.damage);
    const loose = this.isLoose(item);
    ring.material.color.set(0xd9a441).lerp(new THREE.Color(0x2a160c), damage);
    burn.material.opacity = damage * 0.85;
    pad.rotation.set(loose ? 0.5 : 0, 0, loose ? 0.45 : 0);
    pad.position.y = SURFACE + (loose ? 0.16 : 0);
    solder.scale.setScalar(Math.max(0.001, amount) ** 0.5);
  }

  message(item, temperature) {
    if (item && temperature < MELTING_POINT) return "The tip is too cold to melt solder. Press POWER on the screen.";
    if (item && this.isLoose(item)) return "This pad is loose. Solder with a lower temperature, for example 320 °C.";
    if (item?.damage > 0) return "Too hot! The pad burns.";
    const good = this.leds.filter((_, column) => this.isSoldered(column)).length;
    if (good && !this.hasBattery) return "Click the 9V battery to connect it.";
    if (!this.isDone) return "";
    return good < COLUMNS ? `Finished, but ${COLUMNS - good} of the ${COLUMNS} LEDs do not work.` : "All joints are good. The board works!";
  }

  /** Both ends of the resistor in this column conduct. */
  isSoldered(column) {
    return this.pads.every((item) => item.column !== column || (item.amount === 1 && !this.isLoose(item)));
  }

  get isDone() {
    return this.pads.every((item) => item.amount === 1 || this.isLoose(item));
  }

  updateLeds() {
    this.leds.forEach(({ lens, glow, color }, column) => {
      const on = this.hasBattery && this.isSoldered(column);
      glow.visible = on;
      lens.color.copy(LED_OFF).lerp(color, on ? 1 : 0.4);
      lens.emissiveIntensity = on ? 0.9 : 0;
    });
  }

  get state() {
    const { doneTime, hasBattery } = this;
    return { doneTime, hasBattery, pads: this.pads.map(({ amount, damage }) => ({ amount, damage })) };
  }

  restore({ doneTime, hasBattery, pads }) {
    Object.assign(this, { doneTime, hasBattery });
    pads.forEach((saved, i) => this.showPad(Object.assign(this.pads[i], saved)));
  }

  /** Gives a new board some time after the last joint, when the battery is connected. */
  replaceWhenDone(seconds) {
    if (!this.isDone || !this.hasBattery) return;
    if (!this.doneTime) this.sound.jingle();
    this.doneTime += seconds;
    if (this.doneTime < NEW_BOARD_DELAY) return;
    this.doneTime = 0;
    for (const item of this.pads) {
      item.amount = item.damage = 0;
      this.showPad(item);
    }
  }
}
