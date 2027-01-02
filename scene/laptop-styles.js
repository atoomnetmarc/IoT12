// The appearances of the laptop. All sizes are in centimeters, and the middle of the base is at [0, 0, 0].
// Each style has the serial port at the same place: the right side, 18 cm from the middle.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { canvasTexture } from "./texture.js";

const MONO = "ui-monospace, 'DejaVu Sans Mono', monospace";
const SANS = "'Helvetica Neue', Arial, sans-serif";

// Parts

const solid = (color, roughness = 0.6, metalness = 0, more) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness, ...more });
const light = (color) => new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: color, roughness: 0.4 });

/** Puts a shape in a group. */
function put(parent, geometry, material, [x, y, z], [turnX, turnY, turnZ] = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(turnX, turnY, turnZ);
  mesh.castShadow = mesh.receiveShadow = !material.transparent;
  parent.add(mesh);
  return mesh;
}

const box = (width, height, depth, radius = 0.1) =>
  new RoundedBoxGeometry(width, height, depth, 3, Math.min(radius, width / 2, height / 2, depth / 2));
const rod = (radius, length, top = radius) => new THREE.CylinderGeometry(top, radius, length, 40);

/** A picture on a plane: on the base by default, or on the lid. */
function print(parent, [width, height], [x, y, z], draw, { turn = 0, isOnLid = false, glow = null } = {}) {
  const scale = 1024 / width;
  const texture = canvasTexture(1024, Math.ceil(height * scale), (context) => {
    context.scale(scale, scale);
    context.textBaseline = "middle";
    draw(context, width, height);
  });
  texture.redraw();
  const material = new THREE.MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false, roughness: 0.6 });
  if (glow) Object.assign(material, { emissive: new THREE.Color(glow), emissiveMap: texture });
  const mesh = put(parent, new THREE.PlaneGeometry(width, height), material, [x, y, z]);
  mesh.rotation.set(isOnLid ? 0 : -Math.PI / 2, 0, turn);
  return mesh;
}

/** A line of text on a plane. */
const write = (parent, text, size, place, { color = "#fff", font = `700 1px ${SANS}`, ...more } = {}) =>
  print(parent, size, place, (context, width, height) => {
    context.font = font.replace("1px", `${height * 0.8}px`);
    context.fillStyle = color;
    context.textAlign = "center";
    context.fillText(text, width / 2, height / 2, width);
  }, more);

const holes = (color, pitch, radius) => (context, width, height) => {
  context.fillStyle = color;
  for (let x = pitch / 2; x < width; x += pitch) {
    for (let y = pitch / 2; y < height; y += pitch) {
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    }
  }
};

/** A plate with cut corners. It lies on its back; the front is at `height`. */
function cutPlate(width, depth, height, cut) {
  const [x, y] = [width / 2 - 0.15, depth / 2 - 0.15];
  const shape = new THREE.Shape([
    [-x + cut, -y], [x - cut, -y], [x, -y + cut], [x, y - cut], [x - cut, y], [-x + cut, y], [-x, y - cut], [-x, -y + cut],
  ].map(([a, b]) => new THREE.Vector2(a, b)));
  return new THREE.ExtrudeGeometry(shape, {
    depth: height - 0.3, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.15, bevelSegments: 1,
  }).translate(0, 0, 0.15);
}

function trackPoint(parent, place) {
  put(parent, new THREE.SphereGeometry(0.42, 20, 12).scale(1, 0.55, 1), solid(0xd0202c, 0.85), place);
}

// Cyberdeck

const ORANGE = 0xff7a1a;

function buildCyberdeck(laptop) {
  const { group, lid } = laptop;
  const shell = solid(0x343a35, 0.62, 0.35);
  const dark = solid(0x141615, 0.7, 0.2);
  const steel = solid(0xa9adb0, 0.3, 0.9);
  const orange = solid(0xe8641b, 0.5);
  const top = 2.3;
  put(group, cutPlate(33, 22.5, top - 0.1, 1.6), shell, [0, 0.1, 0], [-Math.PI / 2, 0, 0]);
  for (const x of [-15.3, 15.3]) {
    for (const z of [-10.1, 10.1]) {
      put(group, cutPlate(3.2, 3.2, 1.4, 1.2), orange, [x, 0.4, z], [-Math.PI / 2, 0, 0]);
      put(group, rod(0.28, 0.14), steel, [x - Math.sign(x) * 1.1, top + 0.03, z - Math.sign(z) * 0.1]);
    }
  }

  // Keyboard, with light from below
  const { width, depth } = laptop.keyboard.size;
  put(group, box(width + 0.7, 0.1, depth + 0.7), dark, [-2.6, top, -1.9]);
  const below = laptop.addGlow(light(ORANGE), 0.55);
  put(group, new THREE.PlaneGeometry(width, depth), below, [-2.6, top + 0.06, -1.9], [-Math.PI / 2, 0, 0]);

  // Trackball
  put(group, rod(1.75, 0.3, 1.55), dark, [-2.6, top + 0.1, 7.2]);
  put(group, new THREE.SphereGeometry(1.25, 32, 20), laptop.addGlow(solid(0x8a2f06, 0.15, 0, { clearcoat: 1, emissive: ORANGE }), 0.35), [-2.6, top + 0.25, 7.2]);
  for (const x of [-6.2, 1]) put(group, box(3, 0.4, 1.5, 0.15), dark, [x, top + 0.1, 7.2]);

  // Fan
  const fan = laptop.addSpinner(new THREE.Group(), 26);
  fan.position.set(13.2, top + 0.12, 0.3);
  group.add(fan);
  put(group, rod(2.15, 0.1), dark, [13.2, top + 0.02, 0.3]);
  put(group, new THREE.TorusGeometry(2.1, 0.14, 10, 48), laptop.addGlow(light(ORANGE), 1), [13.2, top + 0.12, 0.3], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 7; i++) {
    const blade = new THREE.Group();
    blade.rotation.y = (i / 7) * Math.PI * 2;
    put(blade, box(1.4, 0.05, 0.75, 0.02), shell, [1.15, 0, 0], [0.45, 0.3, 0]);
    fan.add(blade);
  }
  put(fan, rod(0.55, 0.3), steel, [0, 0.02, 0]);
  for (const turn of [0, Math.PI / 2]) put(group, box(4.2, 0.1, 0.12, 0.04), steel, [13.2, top + 0.4, 0.3], [0, turn + 0.4, 0]);

  // Power button, turbo light and knobs
  put(group, rod(1.5, 0.25), steel, [13.2, top + 0.1, -7]);
  const power = put(group, rod(1.1, 0.7, 1), laptop.addGlow(solid(0xb3160d, 0.35, 0, { emissive: 0xff2a10 }), 0.9), [13.2, top + 0.4, -7]);
  laptop.setPowerButton(power);
  write(group, "POWER", [2.4, 0.6], [13.2, top + 0.03, -4.9], { color: "#e9e4d5" });
  write(group, "TURBO", [2.6, 0.8], [13.2, top + 0.03, -3.3], { color: "#ff7a1a", font: `italic 900 1px ${SANS}`, glow: 0xffffff });
  for (const [x, turn] of [[11.9, 0.5], [14.5, -0.8]]) {
    put(group, rod(0.85, 0.9, 0.75), dark, [x, top + 0.45, 5]);
    put(group, box(0.1, 0.06, 0.7, 0.02), orange, [x, top + 0.92, 5], [0, turn, 0]);
  }
  write(group, "RV128  QuBit-V Q5", [7, 0.7], [7.4, top + 0.03, 9.3], { color: "#c9c4b4", font: `700 1px ${MONO}` });

  // Lid, with a panel next to the screen
  put(lid, cutPlate(33, 20.6, 1.2, 1.6), shell, [0, 10.6, -1.25]);
  put(lid, box(27.9, 17.9, 0.2, 0.08), dark, [-1.9, 10.6, -0.05]);
  const bars = ["#4dff88", "#4dff88", "#4dff88", "#ffd23e", "#ff5a2a"];
  for (let column = 0; column < 2; column++) {
    bars.forEach((color, i) => put(lid, box(0.85, 0.5, 0.12, 0.05), laptop.addGlow(light(color), i < 4 - column ? 0.7 : 0.08), [13.5 + column * 1.1, 11.5 + i * 0.75, 0.02]));
  }
  print(lid, [2.4, 5], [14, 6.2, 0], holes("#0b0c0b", 0.48, 0.15), { isOnLid: true });
  write(lid, "Q5", [2.2, 1.3], [14, 17, 0], { color: "#ff7a1a", font: `900 1px ${SANS}`, isOnLid: true });
  for (const x of [-15.4, 15.4]) for (const y of [2, 19.2]) put(lid, rod(0.26, 0.12), steel, [x, y, 0], [Math.PI / 2, 0, 0]);

  // Handle, antenna and hinge
  for (const x of [-6, 6]) put(lid, box(0.9, 2.2, 0.9, 0.2), steel, [x, 21.6, -0.65]);
  put(lid, rod(0.55, 13), orange, [0, 22.5, -0.65], [0, 0, Math.PI / 2]);
  put(lid, rod(0.5, 1.6), dark, [15.2, 21.4, -0.65]);
  put(lid, rod(0.16, 9, 0.1), steel, [15.2, 26, -0.65]);
  put(lid, new THREE.SphereGeometry(0.34, 16, 12), laptop.addGlow(light(0xff3018), 1.5), [15.2, 30.6, -0.65]);
  for (const x of [-11, 0, 11]) put(group, rod(0.85, 6), dark, [x, top + 0.1, -11], [0, 0, Math.PI / 2]);
}

// ThinkPad of the nineties

function buildNineties(laptop) {
  const { group, lid } = laptop;
  const shell = solid(0x202124, 0.88);
  const inside = solid(0x141518, 0.9);
  const top = 3.3;
  put(group, box(33, top - 0.1, 22.5, 0.28), shell, [0, (top + 0.1) / 2, 0]);
  const { width, depth } = laptop.keyboard.size;
  put(group, box(width + 0.5, 0.1, depth + 0.5, 0.04), inside, [0, top, -2.9]);
  trackPoint(group, [-0.95, top + 0.85, -1.75]);

  // Mouse buttons and wrist rest
  for (const x of [-2.9, 2.9]) {
    put(group, box(5.6, 0.5, 1.1, 0.16), solid(0x2c2d31, 0.7), [x, top + 0.12, 4.4]);
    put(group, box(4.4, 0.06, 0.14, 0.03), solid(x < 0 ? 0xc22730 : 0x2b62b8, 0.6), [x, top + 0.38, 4.1]);
  }
  put(group, box(31.6, 0.12, 5, 0.05), solid(0x26272a, 0.95), [0, top, 8]);
  print(group, [4.6, 1.2], [13, top + 0.08, 8.9], (context, w, h) => {
    context.font = `700 ${h * 0.75}px ${SANS}`;
    context.fillStyle = "#c9ccd2";
    context.fillText("Think", 0.1, h / 2, 2.6);
    context.fillText("Pad", 2.75, h / 2, 1.75);
    for (const [i, color] of ["#d8303a", "#3fa452", "#3b73cf"].entries()) {
      context.fillStyle = color;
      context.fillRect(0.1 + i * 1.45, h * 0.9, 1.4, h * 0.1);
    }
  }, { turn: 0.5 });

  // Status lights and power button behind the keyboard
  put(group, box(32, 0.3, 1.3, 0.1), inside, [0, top, -10.3]);
  for (let i = 0; i < 6; i++) {
    const color = i === 4 ? 0xffa01e : 0x3dff6a;
    put(group, box(0.7, 0.1, 0.22, 0.04), laptop.addGlow(light(color), i === 5 ? 0.08 : 0.8), [-4 + i * 1.5, top + 0.17, -10.3]);
  }
  laptop.setPowerButton(put(group, box(2, 0.5, 0.9, 0.2), solid(0xd9dbe0, 0.6), [14.3, top + 0.3, -10.3]));
  put(group, rod(0.16, 0.1), laptop.addGlow(light(0x3dff6a), 1.5), [12.6, top + 0.17, -10.3]);

  // Diskette drive in the front, and vents at the left
  put(group, box(10.4, 1, 0.1, 0.04), inside, [8.5, 1.9, 11.25]);
  put(group, box(9.4, 0.3, 0.1, 0.04), solid(0x050506, 0.9), [8.3, 2.1, 11.29]);
  put(group, box(1.1, 0.36, 0.3, 0.06), solid(0x3a66b0, 0.6), [12.7, 1.6, 11.3]);
  for (let i = 0; i < 12; i++) put(group, box(0.1, 1.5, 0.35, 0.04), inside, [-16.48, 1.8, -7 + i * 0.7]);

  // Thick lid with a deep frame
  put(lid, box(33, 21.3, 1.5, 0.3), shell, [0, 10.9, -0.95]);
  const { width: screen } = STYLES.thinkpad.screen;
  const [high, frame] = [screen * 0.625, 0.7];
  put(lid, box(screen + 0.6, high + 0.6, 0.1, 0.04), solid(0x050506, 0.5), [0, 11.6, -0.2]);
  for (const side of [-1, 1]) {
    put(lid, box(screen + 2 * frame + 0.3, frame, 0.5, 0.2), inside, [0, 11.6 + side * (high / 2 + 0.4), -0.1]);
    put(lid, box(frame, high + 0.8, 0.5, 0.2), inside, [side * (screen / 2 + 0.4), 11.6, -0.1]);
    put(lid, box(1.2, 0.5, 0.6, 0.12), inside, [side * 10, 21.3, -0.1]);
    put(group, rod(0.75, 4), inside, [side * 12, top + 0.25, -11.2], [0, 0, Math.PI / 2]);
  }
  write(lid, "QuBit-V 760Q", [5, 0.75], [-12.6, 1.6, -0.18], { color: "#9fa3ab", isOnLid: true });
  write(lid, "TURBO", [2.2, 0.6], [14, 1.6, -0.18], { color: "#d8303a", font: `italic 900 1px ${SANS}`, isOnLid: true });
}

// Future

const ICE = 0x1f9dff;

function buildFuture(laptop) {
  const { group, lid } = laptop;
  const ceramic = solid(0xe9edf2, 0.22, 0, { clearcoat: 1, clearcoatRoughness: 0.08 });
  const glass = solid(0xcfe8ff, 0.03, 0, { transparent: true, opacity: 0.22, clearcoat: 1 });
  const gold = solid(0xe2a640, 0.18, 1);
  const top = 0.95;
  put(group, box(33, 0.55, 22.5, 0.27), ceramic, [0, top - 0.275, 0]);
  put(group, box(30.5, 0.3, 20, 0.15), solid(0x2a3340, 0.4), [0, 0.28, 0]);
  const edge = laptop.addGlow(light(ICE), 1.1);
  put(group, box(28, 0.1, 0.1, 0.05), edge, [0, 0.55, 11.26]);

  const { width, depth } = laptop.keyboard.size;
  put(group, box(width + 0.5, 0.06, depth + 0.5, 0.03), solid(0x10151d, 0.12, 0, { clearcoat: 1 }), [0, top + 0.01, -1.7]);

  // Touch area: only a line of light
  const outline = (w, d, z) => {
    for (const side of [-1, 1]) {
      put(group, box(w, 0.03, 0.05, 0.015), edge, [0, top + 0.01, z + (side * d) / 2]);
      put(group, box(0.05, 0.03, d, 0.015), edge, [(side * w) / 2, top + 0.01, z]);
    }
  };
  outline(13, 4.6, 7.6);

  // Power: a ring around a drop of glass
  const power = new THREE.Group();
  power.position.set(13.6, top + 0.08, 7.6);
  put(power, rod(1.2, 0.14), ceramic, [0, 0, 0]);
  put(power, new THREE.TorusGeometry(0.95, 0.09, 12, 48), laptop.addGlow(light(ICE), 1.2), [0, 0.08, 0], [Math.PI / 2, 0, 0]);
  put(power, new THREE.SphereGeometry(0.6, 24, 12).scale(1, 0.35, 1), glass, [0, 0.08, 0]);
  group.add(power);
  laptop.setPowerButton(power);

  // The quantum computer is in the glass hinge: golden plates around a cold core
  const tube = new THREE.Group();
  tube.position.set(0, top + 0.75, -10.2);
  tube.rotation.z = Math.PI / 2;
  group.add(tube);
  put(tube, rod(0.95, 29), glass, [0, 0, 0]);
  put(tube, rod(0.16, 28.6), laptop.addGlow(light(0x7a4dff), 1.5), [0, 0, 0]);
  for (const side of [-1, 1]) put(tube, rod(1, 0.9), ceramic, [0, side * 14.8, 0]);
  const plates = laptop.addSpinner(new THREE.Group(), 7);
  tube.add(plates);
  for (let i = 0; i < 15; i++) {
    const y = -12.6 + i * 1.8;
    put(plates, rod(0.42 + 0.3 * Math.abs(Math.sin(i * 0.9)), 0.12), gold, [0, y, 0]);
    for (let wire = 0; wire < 3; wire++) {
      const angle = (wire / 3) * Math.PI * 2 + i * 0.5;
      if (i < 14) put(plates, rod(0.035, 1.8), gold, [Math.cos(angle) * 0.36, y + 0.9, Math.sin(angle) * 0.36]);
    }
  }

  // The screen floats above the hinge
  put(lid, box(32.6, 20.9, 0.3, 0.14), ceramic, [0, 12, -0.19]);
  put(lid, new RoundedBoxGeometry(32.3, 20.6, 0.06, 3, 0.03), solid(0x05070a, 0.08, 0, { clearcoat: 1 }), [0, 12, -0.02]);
  for (const x of [-9, 9]) put(lid, box(1.1, 2.4, 0.16, 0.07), glass, [x, 1, -0.19]);
  put(lid, box(30, 0.08, 0.08, 0.04), edge, [0, 22.5, -0.19]);
}

// Clam: a real clamshell

const CLAM = { width: 33, depth: 26, ribs: 12 };

/** The distance from the hinge to the edge of the shell. The edge is an ellipse that goes through the hinge. */
function clamRadius(angle) {
  const [a, b] = [CLAM.width / 2, CLAM.depth / 2];
  const edge = (2 * b * Math.sin(angle)) / (Math.sin(angle) ** 2 + ((b / a) * Math.cos(angle)) ** 2);
  return edge * (1 + 0.022 * Math.cos(angle * CLAM.ribs * 2));
}

const clamRim = (part, angle) =>
  THREE.MathUtils.smoothstep(part, 0.87, 1) * (0.75 + 0.22 * Math.cos(angle * CLAM.ribs * 2));

/** One side of a half shell. The hinge is at the origin, and the shell lies on its back. */
function clamSurface(heightOf, colorOf) {
  const [columns, rows] = [260, 40];
  const [positions, colors, indices] = [[], [], []];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const angle = (column / columns) * Math.PI;
      const part = row / rows;
      const radius = clamRadius(angle) * part;
      positions.push(Math.cos(angle) * radius, heightOf(part, angle), Math.sin(angle) * radius);
      colors.push(...new THREE.Color(colorOf(part, angle)).toArray());
      if (row === rows || column === columns) continue;
      const first = row * (columns + 1) + column;
      indices.push(first, first + 1, first + columns + 1, first + 1, first + columns + 2, first + columns + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A shell with its ears, the soft edge of the animal and its eyes. */
function halfClam(laptop, thickness) {
  const half = new THREE.Group();
  const [sand, wine, pearl, pink] = [0xf0c9a4, 0x8d3b4e, 0xf6efe9, 0xe7b7c4].map((color) => new THREE.Color(color));
  const rings = (part, angle) => 0.5 + 0.35 * Math.sin(part * 42) * part + 0.3 * Math.cos(angle * CLAM.ribs * 2);
  const outside = clamSurface(
    (part, angle) => clamRim(part, angle) - thickness * Math.sqrt(1 - part ** 2) * (1 + 0.07 * Math.cos(angle * CLAM.ribs * 2)),
    (part, angle) => sand.clone().lerp(wine, THREE.MathUtils.clamp(rings(part, angle), 0, 1)),
  );
  const inside = clamSurface(clamRim, (part) => pearl.clone().lerp(pink, THREE.MathUtils.smoothstep(part, 0.7, 1)));
  put(half, outside, solid(0xffffff, 0.75, 0, { vertexColors: true, side: THREE.DoubleSide }), [0, 0, 0]);
  put(half, inside, solid(0xffffff, 0.22, 0.05, {
    vertexColors: true, side: THREE.DoubleSide, iridescence: 1, iridescenceIOR: 1.6, clearcoat: 0.7,
  }), [0, 0.02, 0]);

  // A scallop really has a row of blue eyes
  const along = (angle, part, height) => {
    const radius = clamRadius(angle) * part;
    return new THREE.Vector3(Math.cos(angle) * radius, clamRim(part, angle) + height, Math.sin(angle) * radius);
  };
  const ruffle = new THREE.CatmullRomCurve3(Array.from({ length: 180 }, (_, i) => {
    const angle = 0.32 + (i / 179) * (Math.PI - 0.64);
    return along(angle, 0.925 + 0.014 * Math.sin(i * 1.3), 0.12 + 0.1 * Math.cos(i * 1.3));
  }));
  put(half, new THREE.TubeGeometry(ruffle, 720, 0.3, 8), solid(0xd9637f, 0.35, 0, { clearcoat: 0.8 }), [0, 0, 0]);
  const iris = laptop.addGlow(solid(0x0b2a66, 0.1, 0, { clearcoat: 1, emissive: 0x2f8dff }), 1.4);
  const eye = new THREE.SphereGeometry(0.26, 16, 12);
  for (let i = 0; i < 26; i++) put(half, eye, iris, along(0.36 + (i / 25) * (Math.PI - 0.72), 0.925, 0.42).toArray());
  return half;
}

function buildClam(laptop) {
  const { group, lid } = laptop;
  const top = 2.5;
  const hinge = -CLAM.depth / 2;
  const lower = halfClam(laptop, 2.3);
  lower.position.set(0, top, hinge);
  const upper = halfClam(laptop, 3.2);
  upper.rotation.x = Math.PI / 2;
  upper.scale.z = -1; // The edge goes up, and the inside looks to the front
  lid.add(upper);
  group.add(lower);
  put(lid, box(24.3, 15.5, 0.16, 0.07), solid(0x120c12, 0.15, 0, { clearcoat: 1 }), [0, 13.4, 0.1]);

  // Ears with a hinge of soft tissue
  const ear = solid(0xc98d7c, 0.7);
  for (const side of [-1, 1]) {
    put(group, box(7, 1.3, 2.6, 0.5), ear, [side * 4.2, top - 0.5, hinge + 0.6], [0, side * 0.12, 0]);
    put(lid, box(7, 2.6, 1.3, 0.5), ear, [side * 4.2, 0.9, -0.8], [0, 0, side * -0.12]);
  }
  put(group, rod(0.8, 11), solid(0x5b2433, 0.5), [0, top + 0.1, hinge], [0, 0, Math.PI / 2]);
  put(group, box(3, 1.4, 2.2, 0.5), ear, [15.6, 0.85, 3]); // Serial port

  // The pearl is the power button
  put(group, new THREE.TorusGeometry(1.75, 0.5, 16, 48), solid(0xe0839a, 0.35, 0, { clearcoat: 0.8 }), [0, top + 0.1, 7.2], [Math.PI / 2, 0, 0]);
  laptop.setPowerButton(put(group, new THREE.SphereGeometry(1.5, 48, 32), laptop.addGlow(solid(0xfff6ee, 0.12, 0.1, {
    iridescence: 1, iridescenceIOR: 1.8, clearcoat: 1, emissive: 0xff9fc0,
  }), 0.35), [0, top + 0.85, 7.2]));
}

// ThinkPad T14 Gen 6. The places come from the front view in its maintenance manual.

function buildT14(laptop) {
  const { group, lid } = laptop;
  const shell = solid(0x26282a, 0.72, 0.1);
  const dark = solid(0x0e0f10, 0.6);
  const top = 1.5;
  put(group, box(33, top - 0.25, 22.5, 0.3), shell, [0, (top + 0.25) / 2, 0]);
  for (const z of [-9, 9]) put(group, box(26, 0.3, 0.8, 0.1), dark, [0, 0.2, z]);
  const { width, depth } = laptop.keyboard.size;
  put(group, box(width + 0.3, 0.06, depth + 0.25, 0.03), dark, [0.08, top, -3.1]);
  put(group, box(6.2, 0.06, 0.9, 0.03), dark, [11.6, top, 3.05]);
  trackPoint(group, [-1.1, top + 0.3, -1.85]);
  for (const x of [-15.55, 15.6]) print(group, [1.15, 10.3], [x, top + 0.012, -2.35], holes("#08090a", 0.19, 0.06));

  // Power button with its light
  put(group, rod(0.72, 0.05), dark, [15.6, top + 0.01, -8.3]);
  laptop.setPowerButton(put(group, rod(0.6, 0.16), solid(0x17181a, 0.35, 0.3), [15.6, top + 0.06, -8.3]));
  put(group, rod(0.08, 0.04), laptop.addGlow(light(0xffffff), 2), [15.6, top + 0.01, -9.3]);

  // TrackPoint buttons with a red line, and the trackpad
  for (const [x, w] of [[-4.75, 4.6], [-1, 2.7], [2.75, 4.6]]) {
    put(group, box(w, 0.14, 1.4, 0.05), solid(0x1b1c1e, 0.5), [x, top + 0.04, 3.7]);
    if (w > 3) put(group, box(w - 0.1, 0.03, 0.09, 0.015), solid(0xc01f2a, 0.5), [x, top + 0.115, 4.33]);
  }
  put(group, box(12.1, 0.05, 5.8, 0.02), solid(0x17181a, 0.3), [-1, top + 0.005, 7.5]);

  const logo = (parent, place, options) => print(parent, [4.2, 1.15], place, (context, w, h) => {
    context.font = `700 ${h * 0.85}px ${SANS}`;
    context.fillStyle = "#060607";
    context.fillText("ThinkPad", 0.1, h * 0.55, w - 0.2);
  }, options);
  logo(group, [13.3, top + 0.012, 8.1], { turn: 0.66 });
  put(group, rod(0.09, 0.03), solid(0xd0202c, 0.4), [12.65, top + 0.02, 8], [0, 0, 0]);

  // Lid with the camera bar
  put(lid, box(33, 21.5, 0.55, 0.25), shell, [0, 10.95, -0.3]);
  put(lid, box(10.4, 1.4, 0.55, 0.25), shell, [0, 21.5, -0.3]);
  put(lid, box(32.3, 20.7, 0.05, 0.02), dark, [0, 10.95, -0.02]);
  put(lid, rod(0.2, 0.05), solid(0x0a1626, 0.05, 0.4, { clearcoat: 1 }), [0, 21.55, 0], [Math.PI / 2, 0, 0]);
  put(lid, rod(0.06, 0.05), laptop.addGlow(light(0xffffff), 1), [0.6, 21.55, 0], [Math.PI / 2, 0, 0]);
  const back = logo(lid, [-12.8, 18.6, -0.585], { isOnLid: true });
  back.rotation.set(0, Math.PI, 0.66);
  put(lid, rod(0.1, 0.03), laptop.addGlow(light(0xff2030), 1.6), [-12.2, 18.9, -0.59], [Math.PI / 2, 0, 0]);
  for (const x of [-13.4, 13.4]) put(group, box(1.5, 0.7, 0.9, 0.25), dark, [x, top + 0.05, -10.9]);
}

const isLetterOrDigit = (code) => /^(Key|Digit)/.test(code);

/**
 * `hinge` is the height and the depth of the turning point of the lid. The place of the screen is relative to this point.
 * `boot` has the colors of the start screen.
 */
export const STYLES = {
  cyberdeck: {
    build: buildCyberdeck,
    lid: { hinge: [2.5, -10.9], degrees: 17 },
    screen: { width: 27, position: [-1.9, 10.6, 0.07] },
    keyboard: {
      layout: "modern", pitch: 1.72, rowPitch: 1.9, travel: 0.28, position: [-2.6, 2.4, -1.9],
      cap: { height: 0.75, radius: 0.14, gap: 0.16, taper: 0.17, material: { roughness: 0.65 } },
      colorOf: (code) => (code === "Escape" || code === "Enter" ? 0xe8641b : isLetterOrDigit(code) || code === "Space" ? 0x3b403d : 0x232625),
      legend: { font: MONO, off: 0x8f8b80, on: 0xffd9a8, wave: 0xff6a00 },
    },
    boot: { text: "#ffc98a", accent: "#ff7a1a", background: "#120a04" },
  },
  thinkpad: {
    build: buildNineties,
    lid: { hinge: [3.5, -11], degrees: 15 },
    screen: { width: 25.6, position: [0, 11.6, -0.12] },
    keyboard: {
      layout: "nineties", pitch: 2.02, rowPitch: 1.98, travel: 0.3, position: [0, 3.35, -2.9],
      cap: { height: 0.7, radius: 0.16, gap: 0.1, taper: 0.2, material: { roughness: 0.85 } },
      colorOf: () => 0x26272b,
      legend: { font: SANS, align: "corner", off: 0xb9bcc2, on: 0xd7dae0, wave: 0x59ff82 },
    },
    boot: { text: "#c9d4e8", accent: "#4f8dff", background: "#04081c" },
  },
  future: {
    build: buildFuture,
    lid: { hinge: [1.7, -10.2], degrees: 15 },
    screen: { width: 31.6, position: [0, 12, 0.03] },
    keyboard: {
      layout: "modern", pitch: 2.06, rowPitch: 2.02, travel: 0.07, position: [0, 1, -1.7],
      cap: { height: 0.12, radius: 0.05, gap: 0.14, material: { roughness: 0.1, clearcoat: 1 } },
      colorOf: () => 0x1b2431,
      legend: { font: SANS, off: 0x3a4656, on: 0xbfeaff, wave: 0xa78bff },
    },
    boot: { text: "#cfeaff", accent: "#8f7bff", background: "#050914" },
  },
  clam: {
    build: buildClam,
    lid: { hinge: [2.7, -CLAM.depth / 2], degrees: 17 },
    screen: { width: 23.6, position: [0, 13.4, 0.2] },
    keyboard: {
      layout: "modern", pitch: 1.6, rowPitch: 1.62, travel: 0.22, position: [0, 2.4, -1.6],
      cap: {
        height: 0.7, radius: 0.35, gap: 0.12,
        material: { roughness: 0.15, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.7 },
      },
      colorOf: (code) => (isLetterOrDigit(code) || code === "Space" ? 0xfff4ea : 0xf0b9c3),
      legend: { font: SANS, off: 0x5b3140, on: 0x5b1a33, wave: 0x1f7dff },
    },
    boot: { text: "#ffe3d6", accent: "#ff7fa6", background: "#1a0813" },
  },
  t14: {
    build: buildT14,
    lid: { hinge: [1.6, -11.2], degrees: 17 },
    screen: { width: 31.1, position: [0, 11.1, 0.02] },
    keyboard: {
      layout: "modern", pitch: 2.007, rowPitch: 1.93, travel: 0.12, position: [0.08, 1.5, -3.1],
      cap: { height: 0.24, radius: 0.08, gap: 0.22, material: { roughness: 0.6 } },
      colorOf: () => 0x1e2022,
      legend: { font: SANS, align: "corner", off: 0x8e9196, on: 0xf1f3f5, wave: 0xff3040 },
    },
    boot: { text: "#e6e7e9", accent: "#e2231a", background: "#0a0a0b" },
  },
};
