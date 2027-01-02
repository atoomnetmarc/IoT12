// The laptop: a 3D model with a hole for the screen. The page behind the hole is a real HTML element.
// Its appearance comes from laptop-styles.js.

import * as THREE from "three";
import { CSS3DObject } from "three/addons/renderers/CSS3DRenderer.js";
import { Keyboard, characterOf } from "./keyboard.js";
import { BOOT_SECONDS, STOP_SECONDS, drawBoot, drawStop } from "./laptop-boot.js";
import { STYLES } from "./laptop-styles.js";

const PAGE = { width: 1200, height: 750 };
const DEFAULT_STYLE = "cyberdeck";
const STYLE_KEY = "laptop-style"; // In the local storage
const TEXT_FIELDS = "textarea, input:not([type]), input[type=text], input[type=password], input[type=number], input[type=search], input[type=url], input[type=email]";
const REPEAT = { delay: 0.45, interval: 0.05 }; // Seconds
const MODIFIERS = { ShiftLeft: "shift", ShiftRight: "shift", ControlLeft: "control", ControlRight: "control" };
const WAVE_SECONDS = 3.5;
const CHORD = [262, 392, 523, 784]; // Hz

function loadStyle() {
  try {
    const name = localStorage.getItem(STYLE_KEY);
    return Object.hasOwn(STYLES, name) ? name : DEFAULT_STYLE;
  } catch {
    return DEFAULT_STYLE; // The browser does not allow storage
  }
}

function saveStyle(name) {
  try {
    localStorage.setItem(STYLE_KEY, name);
  } catch {
    // Without storage, a reload shows the default style
  }
}

export class Laptop {
  /** @param {HTMLElement} page element on the screen, 1200 pixels wide */
  constructor(page) {
    this.element = page;
    this.sound = null;
    this.onChange = () => {}; // After a change of the style
    this.state = "on"; // Or "off", "starting" or "stopping"
    this.seconds = 0; // Since the start of this state
    this.modifiers = { shift: false, control: false };
    this.isCaps = false;
    this.pressed = null;

    this.group = new THREE.Group();
    this.group.position.set(-30, 0, 2);
    this.group.rotation.y = THREE.MathUtils.degToRad(27);
    // Clears the drawing, so that the page behind it shows
    this.screen = new THREE.Mesh(
      new THREE.PlaneGeometry(1, PAGE.height / PAGE.width),
      new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0, blending: THREE.NoBlending }),
    );

    this.cover = Object.assign(document.createElement("canvas"), { ...PAGE, hidden: true });
    this.cover.style.cssText = "position: absolute; inset: 0; z-index: 1; cursor: pointer;";
    this.cover.onclick = () => {
      if (this.state === "off") this.togglePower();
      else if (this.state === "starting") this.enter("on");
    };
    this.picture = this.cover.getContext("2d");
    page.append(this.cover);
    this.page = new CSS3DObject(page);

    this.listen(window);
    // A frame keeps its keys for itself
    page.addEventListener("load", ({ target }) => { if (target.contentWindow) this.listen(target.contentWindow); }, true);
    this.show(loadStyle());
  }

  // Style

  get styles() {
    return Object.keys(STYLES);
  }

  get style() {
    return this.styleName;
  }

  set style(name) {
    if (!Object.hasOwn(STYLES, name)) throw new Error(`Unknown style. Choose from: ${this.styles.join(", ")}`);
    this.show(name);
    saveStyle(name);
  }

  show(name) {
    this.styleName = name;
    this.look = STYLES[name];
    this.glows = [];
    this.spinners = [];
    this.pressed = null;
    this.screen.removeFromParent();
    this.group.traverse(({ geometry, material }) => {
      geometry?.dispose();
      material?.map?.dispose();
      material?.dispose();
    });
    this.group.clear();

    const { lid, screen, keyboard } = this.look;
    this.lid = new THREE.Group();
    this.lid.position.set(0, ...lid.hinge);
    this.lid.rotation.x = -THREE.MathUtils.degToRad(lid.degrees);
    this.keyboard = new Keyboard(keyboard);
    this.keyboard.group.position.set(...keyboard.position);
    this.screen.position.set(...screen.position);
    this.screen.scale.setScalar(screen.width);
    this.lid.add(this.screen);
    this.group.add(this.lid, this.keyboard.group);
    this.look.build(this);

    this.group.updateMatrixWorld(true);
    this.screen.matrixWorld.decompose(this.page.position, this.page.quaternion, this.page.scale);
    this.page.scale.setScalar(screen.width / PAGE.width);
    this.updateParts(0);
    this.onChange();
  }

  /** For the styles: a material that lights up when the laptop is on. */
  addGlow(material, intensity = 1) {
    this.glows.push({ material, intensity });
    return material;
  }

  /** For the styles: an object that turns around its Y axis when the laptop is on. */
  addSpinner(object, speed = 12) {
    this.spinners.push({ object, speed });
    return object;
  }

  /** For the styles: the object that switches the laptop on and off. */
  setPowerButton(object) {
    object.userData.isPower = true;
    this.powerButton = { object, height: object.position.y };
  }

  /** The middle of the screen and the direction that it faces. */
  get view() {
    return {
      center: this.screen.getWorldPosition(new THREE.Vector3()),
      normal: this.screen.getWorldDirection(new THREE.Vector3()),
      height: (this.look.screen.width * PAGE.height) / PAGE.width,
      width: this.look.screen.width,
    };
  }

  /** A place to see the keyboard, the power button and the screen. */
  get keyboardView() {
    return {
      target: this.group.localToWorld(new THREE.Vector3(0, 8, -1)),
      camera: this.group.localToWorld(new THREE.Vector3(0, 50, 62)),
    };
  }

  // Keys and the power button

  /** The key or the power button that an object belongs to. */
  controlOf(object) {
    for (let part = object; part && part !== this.group; part = part.parent) {
      if (part.userData.key || part.userData.isPower) return part.userData;
    }
    return null;
  }

  /** Pushes the key or the power button that the object belongs to. */
  press(object) {
    const { key, isPower } = this.controlOf(object);
    this.pressed = { key, isPower, wait: REPEAT.delay };
    if (isPower) {
      this.sound?.click();
      this.togglePower();
    } else {
      this.sound?.tone({ type: "triangle", from: 420, to: 180, volume: 0.012, seconds: 0.02 });
      key.isDown = true;
      this.type(key);
    }
  }

  release() {
    if (this.pressed?.key) this.pressed.key.isDown = false;
    this.pressed = null;
  }

  /** Shows the keys of the real keyboard, and stops them when the laptop is off. */
  listen(target) {
    for (const type of ["keydown", "keyup"]) {
      target.addEventListener(type, (event) => {
        if (!event.isTrusted) return; // From `type`
        const isInside = target !== window || this.element.contains(event.target);
        if (!isInside && event.target.matches?.("input, textarea")) return;
        const key = this.keyboard.keys.get(event.code);
        if (key) key.isDown = type === "keydown";
        this.isCaps = event.getModifierState("CapsLock");
        this.showModifiers();
        if (!isInside || this.state === "on") return;
        event.preventDefault();
        event.stopImmediatePropagation();
      }, true);
    }
    target.addEventListener("blur", () => {
      for (const key of this.keyboard.keys.values()) key.isDown = false;
    });
  }

  showModifiers() {
    for (const [code, name] of Object.entries(MODIFIERS)) this.keyboard.keys.get(code).isLit = this.modifiers[name];
    this.keyboard.keys.get("CapsLock").isLit = this.isCaps;
  }

  /** The text fields on the page and in its frame. */
  get fields() {
    const roots = [this.element, ...[...this.element.querySelectorAll("iframe")].map((frame) => frame.contentDocument)];
    return roots.flatMap((root) => [...root.querySelectorAll(TEXT_FIELDS)]).filter((field) => !field.disabled && field.getClientRects().length);
  }

  /** The text field that has the focus, or the first one. */
  get field() {
    const { fields } = this;
    return fields.find((field) => field.ownerDocument.activeElement === field) ?? fields[0];
  }

  /** Does what a key of the real keyboard does. Shift and Ctrl stay active for one key. */
  type(key) {
    if (this.state !== "on") return;
    const modifier = MODIFIERS[key.code];
    if (modifier) this.modifiers[modifier] = !this.modifiers[modifier];
    if (key.code === "CapsLock") this.isCaps = !this.isCaps;
    if (!modifier && key.code !== "CapsLock") {
      this.sendKey(key);
      this.modifiers = { shift: false, control: false };
    }
    this.showModifiers();
  }

  sendKey(key) {
    const { field } = this;
    if (!field) return;
    const { shift, control } = this.modifiers;
    const character = characterOf(key, shift, this.isCaps);
    field.ownerDocument.defaultView.focus();
    field.focus({ preventScroll: true });
    const event = new KeyboardEvent("keydown", {
      key: character || key.code, code: key.code, shiftKey: shift, ctrlKey: control, bubbles: true, cancelable: true,
    });
    if (!field.dispatchEvent(event) || control) return;
    this.edit(field, key.code, character, shift);
  }

  /** The browser does not do this for a calculated event. */
  edit(field, code, character, isShift) {
    const run = (command, value) => field.ownerDocument.execCommand(command, false, value);
    const isLine = field.matches("input");
    if (character) run("insertText", character);
    else if (code === "Backspace") run("delete");
    else if (code === "Delete") run("forwardDelete");
    else if (code === "Enter") {
      if (isLine) field.form?.requestSubmit();
      else run("insertText", "\n");
    } else if (code === "Tab") {
      const { fields } = this;
      const next = fields.indexOf(field) + (isShift ? -1 : 1);
      fields.at(next % fields.length).focus();
    } else if (field.selectionStart !== null) {
      const places = {
        ArrowLeft: Math.max(0, field.selectionStart - 1), ArrowRight: field.selectionEnd + 1, Home: 0, End: field.value.length,
      };
      if (code in places) field.setSelectionRange(places[code], places[code]);
    }
  }

  // Power

  enter(state) {
    this.state = state;
    this.seconds = 0;
    this.cover.hidden = state === "on";
    if (state === "off") {
      this.picture.fillStyle = "#000";
      this.picture.fillRect(0, 0, PAGE.width, PAGE.height);
    }
  }

  togglePower() {
    const isOn = this.state === "on" || this.state === "starting";
    this.enter(isOn ? "stopping" : "starting");
    if (isOn) {
      this.sound?.tone({ type: "sawtooth", from: 700, to: 30, volume: 0.09, seconds: 0.9 });
      this.sound?.tone({ from: 1800, to: 60, volume: 0.18, seconds: 0.6, delay: 0.25 });
      return;
    }
    this.sound?.tone({ type: "sawtooth", from: 40, to: 900, volume: 0.07, seconds: 2.6 });
    this.sound?.tone({ from: 90, to: 2600, volume: 0.08, seconds: 1.9, delay: 0.3 });
    CHORD.forEach((from, i) => this.sound?.tone({ type: "triangle", from, volume: 0.16, seconds: 0.9, delay: 3 + i * 0.05 }));
  }

  /** The brightness of the lights: 1 is normal, and more is turbo. */
  get level() {
    const { state, seconds } = this;
    if (state === "off") return 0;
    if (state === "stopping") return Math.max(0, 1 - seconds / 0.8);
    if (state === "on") return 1;
    const turbo = seconds > 2 ? 0.8 * Math.max(0, 1 - (seconds - 2) / 1.4) : 0;
    return Math.min(1, seconds / 1.2) * (seconds < 0.5 ? 0.5 + 0.5 * Math.sin(seconds * 70) : 1) + turbo;
  }

  updateParts(seconds) {
    const { level, powerButton } = this;
    for (const { material, intensity } of this.glows) material.emissiveIntensity = level * intensity;
    for (const { object, speed } of this.spinners) object.rotation.y += seconds * speed * level ** 2;
    powerButton.object.position.y = powerButton.height - (this.pressed?.isPower ? 0.1 : 0);
    const wave = this.state === "starting" && this.seconds < WAVE_SECONDS ? this.seconds : null;
    this.keyboard.update(seconds, level, wave);
  }

  update(seconds) {
    this.seconds += seconds;
    if (this.state === "starting") {
      if (this.seconds < BOOT_SECONDS) drawBoot(this.picture, this.seconds, this.look.boot);
      else this.enter("on");
    }
    if (this.state === "stopping") {
      if (this.seconds < STOP_SECONDS) drawStop(this.picture, this.seconds, this.look.boot);
      else this.enter("off");
    }
    if (this.pressed?.key) {
      this.pressed.wait -= seconds;
      if (this.pressed.wait < 0 && !MODIFIERS[this.pressed.key.code] && this.pressed.key.code !== "CapsLock") {
        this.pressed.wait = REPEAT.interval;
        this.type(this.pressed.key);
      }
    }
    this.updateParts(seconds);
  }
}
