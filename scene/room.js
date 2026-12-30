// The room behind the desk: a hackerspace.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { drawSegments } from "./segments.js";
import { canvasTexture } from "./texture.js";

const FLOOR = -74;
const WALL = -200;
const SCALE = 0.62; // A smaller room shows more behind the desk
const FLASH_MS = 500;
const SIGN = { columns: 66, rows: 12, dot: 8 };

const material = (color, roughness = 0.6, more) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
const light = (color) => new THREE.MeshBasicMaterial({ color });

function box(size, position, surface) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), surface);
  mesh.position.set(...position);
  return mesh;
}

/** A stick between two points. */
function stick(from, to, radius, surface) {
  const [start, end] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), 10), surface);
  mesh.position.lerpVectors(start, end, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize());
  return mesh;
}

/** A wall painting of copper tracks, as on a circuit board. */
function muralTexture() {
  const [width, height, step] = [2048, 1024, 32];
  const texture = canvasTexture(width, height, (context) => {
    context.fillStyle = "#123a44";
    context.fillRect(0, 0, width, height);
    context.lineWidth = 7;
    context.lineJoin = "round";
    const used = new Set();
    for (let i = 0; i < 150; i++) {
      let [x, y] = [Math.floor(Math.random() * width / step), Math.floor(Math.random() * height / step)];
      let direction = Math.floor(Math.random() * 8);
      const track = [];
      while (track.length < 26 && !used.has(`${x},${y}`)) {
        used.add(`${x},${y}`);
        track.push([x * step, y * step]);
        if (Math.random() < 0.22) direction += Math.random() < 0.5 ? 1 : -1;
        x += Math.round(Math.cos((direction * Math.PI) / 4));
        y += Math.round(Math.sin((direction * Math.PI) / 4));
      }
      if (track.length < 4) continue;
      context.strokeStyle = context.fillStyle = Math.random() < 0.8 ? "#a8623a" : "#2f8f96";
      context.beginPath();
      for (const point of track) context.lineTo(...point);
      context.stroke();
      for (const [viaX, viaY] of [track[0], track.at(-1)]) {
        context.beginPath();
        context.arc(viaX, viaY, 12, 0, Math.PI * 2);
        context.fill();
      }
    }
  });
  texture.redraw();
  return texture;
}

function floorTexture() {
  const texture = canvasTexture(1024, 1024, (context) => {
    for (let row = 0; row < 16; row++) {
      for (let x = -Math.random() * 300; x < 1024; x += 300) {
        context.fillStyle = `hsl(${22 + Math.random() * 10} ${28 + Math.random() * 14}% ${20 + Math.random() * 18}%)`;
        context.fillRect(x, row * 64, 298, 62);
      }
    }
  });
  texture.redraw();
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 2);
  return texture;
}

/** A steel rack with boxes of parts. */
function rack(x) {
  const group = new THREE.Group();
  const steel = material(0x8b9198, 0.5, { metalness: 0.5 });
  const colors = [0xd8402c, 0x2d63b8, 0xe8b21e, 0x3c9a56, 0xc9d3da, 0xc9d3da, 0xaab6bf, 0x34383e];
  const bins = colors.map((color) => material(color, 0.45));
  for (const side of [-48, 48]) for (const depth of [-18, 18]) group.add(box([3, 190, 3], [side, 95, depth], steel));
  for (let level = 0; level < 6; level++) {
    const height = 12 + level * 34;
    group.add(box([100, 2, 40], [0, height, 0], steel));
    for (let place = -42; place < 40;) {
      const width = 11 + Math.random() * 14;
      const tall = 10 + Math.random() * 15;
      const surface = bins[Math.floor(Math.random() * bins.length)];
      if (Math.random() < 0.88) group.add(box([width, tall, 30], [place + width / 2, height + 1 + tall / 2, 2], surface));
      place += width + 1.5;
    }
  }
  group.position.set(x, FLOOR, WALL + 24);
  return group;
}

/** A lamp in the shape of a planet with a ring, on a tripod. */
function planetLamp() {
  const group = new THREE.Group();
  const steel = material(0x33383e, 0.5, { metalness: 0.6 });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(16, 40, 28), light(0xffb46b));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(26, 2.6, 12, 64).scale(1, 1, 0.25), light(0x59d6d0));
  planet.position.y = ring.position.y = 128;
  ring.rotation.set(1.25, 0.35, 0);
  group.add(planet, ring);
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + 0.5;
    group.add(stick([Math.cos(angle) * 28, 0, Math.sin(angle) * 28], [0, 113, 0], 1.1, steel));
  }
  const glow = new THREE.PointLight(0xffc48a, 3000, 160);
  glow.position.copy(planet.position);
  group.add(glow);
  group.position.set(84, FLOOR, -130);
  return group;
}

/** The banner of the space: a soldering tip with a flame. */
function banner() {
  const texture = canvasTexture(256, 640, (context) => {
    context.fillStyle = "#e4533a";
    context.fillRect(0, 0, 256, 640);
    context.fillStyle = "#2a1f3d";
    context.fillRect(0, 590, 256, 50);

    context.fillStyle = "#ffd9a0";
    context.beginPath();
    context.moveTo(128, 60);
    context.bezierCurveTo(215, 150, 200, 225, 128, 235);
    context.bezierCurveTo(56, 225, 60, 160, 100, 130);
    context.bezierCurveTo(104, 160, 118, 160, 122, 140);
    context.bezierCurveTo(128, 110, 118, 90, 128, 60);
    context.fill();
    context.fillStyle = "#2a1f3d";
    context.beginPath();
    for (const point of [[128, 160], [146, 232], [146, 330], [110, 330], [110, 232]]) context.lineTo(...point);
    context.fill();
    context.fillRect(98, 338, 60, 34);

    context.textAlign = "center";
    context.fillStyle = "#fff3dc";
    context.font = "800 34px system-ui";
    context.fillText("THE", 128, 430);
    context.font = "800 50px system-ui";
    context.fillText("HOT TIP", 128, 480);
    context.font = "700 25px system-ui";
    context.fillText("HACKERSPACE", 128, 522);
    context.font = "500 19px system-ui";
    context.fillText("if it smokes, it runs", 128, 622);
  });
  texture.redraw();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(50, 125), material(0xffffff, 0.8, { map: texture }));
  mesh.position.set(134, 12, WALL + 2);
  return mesh;
}

/** A desktop computer of the seventies. */
function oldComputer() {
  const group = new THREE.Group();
  const shell = material(0xe4dfcf, 0.55);
  const screen = canvasTexture(256, 192, (context) => {
    context.fillStyle = "#04140b";
    context.fillRect(0, 0, 256, 192);
    context.fillStyle = "#4dffa0";
    context.font = "600 20px ui-monospace, monospace";
    ["*** READY ***", "", "10 PRINT \"HOT\"", "20 GOTO 10", "RUN", "HOT", "HOT"].forEach((line, i) => context.fillText(line, 14, 30 + i * 24));
  });
  screen.redraw();
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), new THREE.MeshBasicMaterial({ map: screen }));
  glass.position.set(0, 25, 13.1);
  const part = (size, position, surface) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 3, 1.2), surface);
    mesh.position.set(...position);
    return mesh;
  };
  group.add(part([46, 11, 38], [0, 5.5, 0], shell), part([32, 26, 26], [0, 25, 0], shell), part([40, 3, 14], [0, 1.5, 30], shell), glass);
  group.add(part([36, 1.4, 10], [0, 3.1, 30], material(0x2c2a28)));
  return group;
}

/** The table at the back, with the clock, the computer and LED tubes. */
function backTable(clock) {
  const group = new THREE.Group();
  const frame = material(0x9aa0a7, 0.4, { metalness: 0.6 });
  group.add(box([190, 3, 60], [0, 70, 0], material(0xe8e6e3, 0.45)));
  for (const x of [-88, 88]) for (const z of [-25, 25]) group.add(box([4, 70, 4], [x, 35, z], frame));

  const face = new THREE.Mesh(new THREE.PlaneGeometry(56, 22), new THREE.MeshBasicMaterial({ map: clock }));
  face.position.set(-22, 84.5, 12.1);
  group.add(box([60, 25, 6], [-22, 84, 9], material(0x0c0c10, 0.3)), face);

  const computer = oldComputer();
  computer.position.set(44, 71.5, -4);
  computer.rotation.y = -0.25;
  group.add(computer);

  [-84, -66, -48, -30, -12, 6].forEach((x, i) => {
    group.add(box([1.8, 62, 1.8], [x, 112 + (i % 2) * 5, -27], light([0xff6a4d, 0xff9a3d, 0xffd34d, 0x59d6d0, 0x4d8dff, 0xa06bff][i])));
  });
  group.position.set(0, FLOOR, -165);
  return group;
}

function chair() {
  const group = new THREE.Group();
  const cloth = material(0x2a9d94, 0.9);
  const steel = material(0x33363b, 0.5);
  const back = new THREE.Mesh(new RoundedBoxGeometry(46, 54, 9, 5, 4), cloth);
  back.position.set(0, 76, 20);
  back.rotation.x = 0.12;
  const seat = new THREE.Mesh(new RoundedBoxGeometry(48, 9, 46, 5, 4), cloth);
  seat.position.y = 45;
  group.add(back, seat, stick([0, 8, 0], [0, 42, 0], 3, steel), box([5, 32, 3], [0, 55, 23], steel));
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    group.add(stick([0, 9, 0], [Math.cos(angle) * 30, 4, Math.sin(angle) * 30], 2, steel));
  }
  group.position.set(-86, FLOOR, -88);
  group.rotation.y = 0.6;
  return group;
}

const drawClock = (context, text) => {
  context.fillStyle = "#0b0a12";
  context.fillRect(0, 0, 512, 200);
  context.shadowColor = "#ff7a3d";
  context.shadowBlur = 26;
  drawSegments(context, text, 48, 36, 128, "#ffe9d6");
  context.shadowBlur = 0;
};

/** Shows text as the yellow dots of an LED sign. */
function drawSign(context, text) {
  const { columns, rows, dot } = SIGN;
  const small = Object.assign(document.createElement("canvas"), { width: columns, height: rows }).getContext("2d", { willReadFrequently: true });
  small.fillStyle = "#fff";
  small.font = "700 11px ui-monospace, monospace";
  small.textAlign = "center";
  small.fillText(text, columns / 2, 10);
  const { data } = small.getImageData(0, 0, columns, rows);
  context.fillStyle = "#0d0c08";
  context.fillRect(0, 0, columns * dot, rows * dot);
  for (let i = 0; i < columns * rows; i++) {
    context.fillStyle = data[i * 4 + 3] > 110 ? "#ffd21f" : "#262111";
    context.beginPath();
    context.arc(((i % columns) + 0.5) * dot, (Math.floor(i / columns) + 0.5) * dot, dot * 0.38, 0, Math.PI * 2);
    context.fill();
  }
}

/** A smoke alarm with a red light. */
function smokeAlarm() {
  const group = new THREE.Group();
  const cover = new THREE.Mesh(new THREE.CylinderGeometry(6, 8, 4, 40), material(0xf1efe9, 0.5));
  cover.rotation.x = Math.PI / 2;
  const lens = new THREE.Mesh(new THREE.SphereGeometry(1.8, 18, 12), light(0x4a0d0a));
  lens.position.z = 2.6;
  const flash = new THREE.PointLight(0xff2a1a, 0, 220);
  flash.position.z = 30;
  group.add(cover, lens, flash);
  group.position.set(-39, 80, WALL + 2);
  return { group, lens, flash };
}

export class Room {
  constructor() {
    this.group = new THREE.Group();
    this.group.scale.setScalar(SCALE);
    this.group.position.z = -32;
    this.clock = canvasTexture(512, 200, drawClock);
    this.sign = canvasTexture(SIGN.columns * SIGN.dot, SIGN.rows * SIGN.dot, drawSign);

    const wall = new THREE.Mesh(new THREE.PlaneGeometry(760, 380), material(0xffffff, 0.9, { map: muralTexture() }));
    wall.position.set(0, FLOOR + 190, WALL);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 500), material(0xffffff, 0.6, { map: floorTexture() }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, FLOOR, WALL + 250);

    const sign = new THREE.Mesh(new THREE.PlaneGeometry(71.5, 13), new THREE.MeshBasicMaterial({ map: this.sign }));
    sign.position.set(43, 72, WALL + 5.2);
    const warm = new THREE.PointLight(0xff9a5c, 3500, 140);
    warm.position.set(-60, 45, -150);
    const purple = new THREE.PointLight(0xb05cff, 3000, 150);
    purple.position.set(10, 60, -125);
    this.alarm = smokeAlarm();
    this.group.add(
      this.alarm.group,
      wall, floor, box([77, 17, 5], [43, 72, WALL + 2.5], material(0x17181a)), sign, warm, purple,
      rack(-150), rack(-255), rack(215), planetLamp(), banner(), backTable(this.clock), chair(),
    );
  }

  /** Shows the time on the clock, and the temperature of the tip or the smoke alarm on the sign. */
  update(tip, alarm) {
    const time = new Date().toTimeString().slice(0, 5);
    if (time !== this.time) this.clock.redraw(time);
    this.time = time;
    const flash = alarm && performance.now() % FLASH_MS < FLASH_MS / 2;
    this.alarm.lens.material.color.set(flash ? 0xff3a28 : 0x4a0d0a);
    this.alarm.flash.intensity = flash ? 9000 : 0;
    const request = performance.now() % (FLASH_MS * 4) < FLASH_MS * 2 ? "PLEASE" : "STOP!";
    const text = alarm ? request : `TIP ${Math.round(tip)}\u00b0C`;
    if (text !== this.text) this.sign.redraw(text);
    this.text = text;
  }
}
