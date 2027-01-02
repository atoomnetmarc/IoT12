// The keyboard of the laptop: a US layout with keys that move.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { canvasTexture } from "./texture.js";

const ATLAS_WIDTH = 2048;
const TRAVEL_SPEED = 22; // Per second
const WAVE = { speed: 16, width: 3.5 }; // Centimeters
const TEXT_KEY = /^(Key|Digit|Minus|Equal|Bracket|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash)/;

const key = (code, label, width = 1, shifted = "") => ({ code, label, width, shifted });
const gap = (width) => ({ width });
/** Two keys of half the height in one place. */
const stack = (upper, lower) => ({ width: 1, stacked: [upper, lower] });
const letters = (text) => [...text].map((letter) => key(`Key${letter}`, letter));
const functionKeys = (from, to, width) =>
  Array.from({ length: to - from + 1 }, (_, i) => key(`F${from + i}`, `F${from + i}`, width));

const ARROWS = {
  left: key("ArrowLeft", "\u2190"), up: key("ArrowUp", "\u2191"), down: key("ArrowDown", "\u2193"), right: key("ArrowRight", "\u2192"),
};

const MAIN_ROWS = [
  { keys: [
    key("Backquote", "`", 1, "~"), ...[..."1234567890"].map((digit, i) => key(`Digit${digit}`, digit, 1, "!@#$%^&*()"[i])),
    key("Minus", "-", 1, "_"), key("Equal", "=", 1, "+"), key("Backspace", "Backspace", 1.5),
  ] },
  { keys: [
    key("Tab", "Tab", 1.4), ...letters("QWERTYUIOP"),
    key("BracketLeft", "[", 1, "{"), key("BracketRight", "]", 1, "}"), key("Backslash", "\\", 1.1, "|"),
  ] },
  { keys: [
    key("CapsLock", "CapsLock", 1.75), ...letters("ASDFGHJKL"),
    key("Semicolon", ";", 1, ":"), key("Quote", "'", 1, '"'), key("Enter", "Enter", 1.75),
  ] },
  { keys: [
    key("ShiftLeft", "Shift", 2.2), ...letters("ZXCVBNM"),
    key("Comma", ",", 1, "<"), key("Period", ".", 1, ">"), key("Slash", "/", 1, "?"), key("ShiftRight", "Shift", 2.3),
  ] },
];

/** The rows of each layout. All rows have a width of 14.5 keys. */
export const LAYOUTS = {
  modern: [
    { height: 0.72, keys: [
      key("Escape", "Esc", 1.3), ...functionKeys(1, 12, 0.8),
      key("Home", "Home", 0.8), key("End", "End", 0.8), key("Insert", "Insert", 0.8), key("Delete", "Delete", 1.2),
    ] },
    ...MAIN_ROWS,
    { keys: [
      key("ControlLeft", "Ctrl", 1.1), key("Fn", "Fn", 1.1), key("MetaLeft", "\u229e"), key("AltLeft", "Alt"), key("Space", "", 4.4),
      key("AltRight", "Alt"), key("Copilot", "|Q>", 0.95), key("ControlRight", "Ctrl", 0.95),
      stack(key("PageUp", "PgUp"), ARROWS.left), stack(ARROWS.up, ARROWS.down), stack(key("PageDown", "PgDn"), ARROWS.right),
    ] },
  ],
  nineties: [
    { height: 0.62, keys: [
      key("Escape", "Esc", 1.2), gap(4.3), key("PrintScreen", "PrtSc"), key("ScrollLock", "ScrLk"), key("Pause", "Pause"), gap(3),
      key("Insert", "Insert"), key("Home", "Home"), key("PageUp", "PgUp"),
    ] },
    { height: 0.74, keys: [
      ...functionKeys(1, 4, 0.9), gap(0.35), ...functionKeys(5, 8, 0.9), gap(0.35), ...functionKeys(9, 12, 0.9),
      key("Delete", "Delete"), key("End", "End"), key("PageDown", "PgDn"),
    ] },
    ...MAIN_ROWS,
    { keys: [
      key("Fn", "Fn", 1.2), key("ControlLeft", "Ctrl", 1.2), key("AltLeft", "Alt", 1.2), key("Space", "", 5.5),
      key("AltRight", "Alt", 1.2), key("ControlRight", "Ctrl", 1.2),
      stack(null, ARROWS.left), stack(ARROWS.up, ARROWS.down), stack(null, ARROWS.right),
    ] },
  ],
};
const LAYOUT_WIDTH = 14.5;

/** The text that a key types. */
export function characterOf({ code, label, shifted }, isShift, isCaps) {
  if (code === "Space") return " ";
  if (!TEXT_KEY.test(code)) return "";
  if (code.startsWith("Key")) return isShift === isCaps ? label.toLowerCase() : label;
  return isShift ? shifted : label;
}

/** The places of the keys, in centimeters from the middle of the keyboard. */
function placeKeys(rows, pitch, rowPitch) {
  const depth = rows.reduce((sum, { height = 1 }) => sum + height * rowPitch, 0);
  const places = [];
  let z = -depth / 2;
  for (const { height = 1, keys } of rows) {
    let x = (-LAYOUT_WIDTH / 2) * pitch;
    for (const item of keys) {
      const width = item.width * pitch;
      const place = { x: x + width / 2, width };
      if (item.code) places.push({ ...item, ...place, z: z + (height * rowPitch) / 2, depth: height * rowPitch });
      item.stacked?.forEach((half, i) => {
        if (half) places.push({ ...half, ...place, z: z + (i + 0.5) * 0.5 * rowPitch, depth: rowPitch / 2 });
      });
      x += width;
    }
    z += height * rowPitch;
  }
  return { places, width: LAYOUT_WIDTH * pitch, depth };
}

/** All labels in one white picture. The material of each key gives the color. */
function labelTexture({ places, width, depth }, { font, align }, { gap: space, taper = 0 }) {
  const scale = ATLAS_WIDTH / width;
  const edge = space / 2 + taper; // Around the flat top of a key
  const texture = canvasTexture(ATLAS_WIDTH, Math.ceil(depth * scale), (context) => {
    context.fillStyle = "#fff";
    context.textBaseline = "middle";
    for (const { label, shifted, x, z, width: keyWidth, depth: keyDepth } of places) {
      const isWord = label.length > 1;
      const isCorner = align === "corner" || (isWord && keyWidth > keyDepth * 1.3);
      const high = (keyDepth - 2 * edge) * scale;
      const size = isWord ? Math.min(high * 0.5, 30) : Math.min(high * (shifted ? 0.42 : 0.8), 56);
      context.font = `${size}px ${font}`;
      context.textAlign = isCorner ? "left" : "center";
      const left = (x + width / 2 + (isCorner ? -keyWidth / 2 + edge + 0.14 : 0)) * scale;
      const middle = (z + depth / 2) * scale;
      const room = (keyWidth - 2 * edge - 0.16) * scale;
      if (shifted) {
        context.fillText(shifted, left, middle - size * 0.5, room);
        context.fillText(label, left, middle + size * 0.5, room);
      } else context.fillText(label, left, isCorner && !isWord && keyDepth > 1 ? middle - high * 0.12 : middle, room);
    }
  });
  texture.redraw();
  return texture;
}

/** A plane that shows one part of the picture with the labels. */
function labelGeometry(place, { width, depth }) {
  const geometry = new THREE.PlaneGeometry(place.width, place.depth).rotateX(-Math.PI / 2);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (place.x + position.getX(i)) / width + 0.5, 0.5 - (place.z + position.getZ(i)) / depth);
  }
  return geometry;
}

function capGeometry(width, depth, { height, radius, taper = 0 }) {
  const geometry = new RoundedBoxGeometry(width, height, depth, 3, Math.min(radius, height / 2, depth / 2));
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) <= 0) continue;
    position.setX(i, position.getX(i) - Math.sign(position.getX(i)) * taper);
    position.setZ(i, position.getZ(i) - Math.sign(position.getZ(i)) * taper);
  }
  if (taper) geometry.computeVertexNormals();
  return geometry;
}

export class Keyboard {
  /**
   * @param {object} style
   * @param {string} style.layout a name from LAYOUTS
   * @param {number} style.pitch width of a key with the space around it
   * @param {number} style.rowPitch
   * @param {number} style.travel how deep a key goes
   * @param {{ height: number, radius: number, gap: number, taper?: number, material: object }} style.cap
   * @param {(code: string) => number} style.colorOf color of a key
   * @param {{ font: string, align?: string, off: number, on: number, wave: number }} style.legend
   */
  constructor(style) {
    this.style = style;
    this.group = new THREE.Group();
    this.keys = new Map();
    this.colors = Object.fromEntries(["off", "on", "wave"].map((name) => [name, new THREE.Color(style.legend[name])]));
    const plan = placeKeys(LAYOUTS[style.layout], style.pitch, style.rowPitch);
    this.size = plan;
    const map = labelTexture(plan, style.legend, style.cap);
    const materials = new Map();
    for (const place of plan.places) {
      const color = style.colorOf(place.code);
      if (!materials.has(color)) materials.set(color, new THREE.MeshPhysicalMaterial({ ...style.cap.material, color }));
      const cap = new THREE.Mesh(
        capGeometry(place.width - style.cap.gap, place.depth - style.cap.gap, style.cap), materials.get(color));
      cap.receiveShadow = true;
      const label = new THREE.Mesh(
        labelGeometry(place, plan), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
      label.position.y = style.cap.height / 2 + 0.015;
      const group = new THREE.Group();
      group.position.set(place.x, style.cap.height / 2, place.z);
      group.add(cap, label);
      group.userData.key = { ...place, group, print: label, isDown: false, isLit: false, depth: 0 };
      this.keys.set(place.code, group.userData.key);
      this.group.add(group);
    }
  }

  /** `level` is the brightness, and `wave` the seconds since the light started, or null. */
  update(seconds, level, wave) {
    const { travel, cap } = this.style;
    for (const key of this.keys.values()) {
      key.depth += ((key.isDown ? 1 : 0) - key.depth) * Math.min(1, seconds * TRAVEL_SPEED);
      key.group.position.y = cap.height / 2 - key.depth * travel;
      const distance = wave === null ? Infinity : Math.hypot(key.x - this.size.width / 2, key.z + this.size.depth / 2) - wave * WAVE.speed;
      const ripple = Math.max(Math.exp(-((distance / WAVE.width) ** 2)), key.isLit ? 1 : 0, key.depth * level);
      key.print.material.color.lerpColors(this.colors.off, this.colors.on, Math.min(1, level)).lerp(this.colors.wave, ripple);
    }
  }
}
