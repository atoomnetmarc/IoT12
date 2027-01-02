// The workbench: puts the parts together, handles the pointer and draws the scene.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { CSS3DRenderer } from "three/addons/renderers/CSS3DRenderer.js";
import { createDesk, createLights } from "./desk.js";
import { Device } from "./device.js";
import { Iron } from "./iron.js";
import { Laptop } from "./laptop.js";
import { Mug } from "./mug.js";
import { Room } from "./room.js";
import { Smoke } from "./smoke.js";
import { Sound } from "./sound.js";
import { Thermometer } from "./thermometer.js";
import { Workpiece } from "./workpiece.js";

const FIELD_OF_VIEW = 32;
const DESIGN_ASPECT = 1.5; // A narrower window puts the camera further away
const FLIGHT_SECONDS = 1.6;
const COOLING = { air: 0, pad: 0.12, sponge: 0.55 }; // W/K
const SHAKE_INTERVAL_MS = 250;
const ALARM_DELAY_S = 2.5;
const ROOM_TEMPERATURE = 21.5;

const VIEWS = {
  device: { target: [1, 4.2, 6], camera: [7, 13, 38] },
  solder: { target: [7, 2, 13.5], camera: [7, 29, 50] },
  coffee: { target: [26, 4, 4], camera: [33, 27, 40] },
  desk: { target: [-1, 14, 3], camera: [8, 34, 106] },
};

export class Workbench {
  /**
   * @param {HTMLElement} stage
   * @param {HTMLElement} page the browser of the laptop
   * @param {(action: object) => void} act sends an action to the virtual board
   * @param {(text: string) => void} hint shows a hint, or hides it when empty
   */
  constructor(stage, page, act, hint) {
    Object.assign(this, { stage, act, hint });
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2b3136);
    this.camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 400);
    this.pageScene = new THREE.Scene();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.clock = new THREE.Timer();
    this.cooling = COOLING.air;
    this.lastShake = 0;
    this.grabbed = null;

    this.smokySeconds = 0;
    this.sound = new Sound();
    this.device = new Device();
    this.mug = new Mug();
    this.iron = new Iron(this.mug);
    this.inCoffee = false;
    this.workpiece = new Workpiece(this.sound);
    this.laptop = new Laptop(page);
    this.laptop.sound = this.sound;
    this.smoke = new Smoke();
    this.thermometer = new Thermometer(this.mug);
    this.room = new Room();
    this.desk = createDesk();
    this.scene.add(
      this.desk, ...createLights(), this.device.group, this.iron.group, this.iron.holder, this.iron.cable.mesh,
      this.workpiece.group, this.laptop.group, this.mug.group, this.thermometer.group, this.room.group, this.smoke.points,
    );
    this.pageScene.add(this.laptop.page);

    this.createRenderers();
    this.createControls();
    new ResizeObserver(() => this.resize()).observe(stage);
    this.resize();
    this.jumpTo("device");
  }

  createRenderers() {
    this.pageRenderer = new CSS3DRenderer();
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.stage.append(this.pageRenderer.domElement, this.renderer.domElement);
    const generator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.38;
  }

  createControls() {
    const canvas = this.renderer.domElement;
    // Before OrbitControls, so that a grabbed object stops the camera
    canvas.addEventListener("pointerdown", (event) => this.onDown(event));
    canvas.addEventListener("mousedown", (event) => { if (this.grabbed === "laptop control") event.preventDefault(); }); // The page keeps the focus
    canvas.addEventListener("pointermove", (event) => this.onMove(event));
    canvas.addEventListener("pointerup", () => this.onUp());
    canvas.addEventListener("pointercancel", () => this.onUp());
    this.pageRenderer.domElement.addEventListener("pointermove", ({ target }) => {
      if (!target.closest(".browser")) this.usePage(false);
    });

    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, {
      enableDamping: true, minDistance: 9, maxDistance: 130, maxPolarAngle: Math.PI * 0.485, zoomToCursor: true,
    });
    this.controls.addEventListener("start", () => { this.flight = null; });
  }

  /** Gives the pointer to the page on the laptop, or to the scene. */
  usePage(use) {
    this.renderer.domElement.style.pointerEvents = use ? "none" : "auto";
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.stage;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.pageRenderer.setSize(width, height);
  }

  // Camera

  viewOf(name) {
    const halfAngle = Math.tan(THREE.MathUtils.degToRad(FIELD_OF_VIEW / 2));
    if (name === "laptop") {
      const { center, normal, width, height } = this.laptop.view;
      const distance = (Math.max(height, width / this.camera.aspect) / 2 / halfAngle) * 1.32;
      const middle = center.clone();
      middle.y -= height * 0.07; // Room for the buttons
      return { target: middle.clone().addScaledVector(normal, 0.1), camera: middle.addScaledVector(normal, distance) };
    }
    const { target, camera } = name === "keyboard" ? this.laptop.keyboardView
      : { target: new THREE.Vector3(...VIEWS[name].target), camera: new THREE.Vector3(...VIEWS[name].camera) };
    const offset = camera.sub(target);
    offset.multiplyScalar(Math.max(1, DESIGN_ASPECT / this.camera.aspect));
    return { target, camera: target.clone().add(offset) };
  }

  jumpTo(name) {
    const view = this.viewOf(name);
    this.camera.position.copy(view.camera);
    this.controls.target.copy(view.target);
  }

  flyTo(name, seconds = FLIGHT_SECONDS) {
    this.usePage(false);
    this.flight = {
      from: { camera: this.camera.position.clone(), target: this.controls.target.clone() },
      to: this.viewOf(name),
      seconds,
      progress: 0,
    };
  }

  /** The state to continue with later. The heat controller has the switch and the plug. */
  get state() {
    const view = this.flight?.to ?? { camera: this.camera.position, target: this.controls.target };
    return {
      camera: view.camera.toArray(),
      target: view.target.toArray(),
      ironInCoffee: this.iron.standing,
      probe: this.thermometer.place,
      workpiece: this.workpiece.state,
    };
  }

  restore({ camera, target, ironInCoffee, probe, workpiece }, { supplyOn, connected }) {
    this.camera.position.fromArray(camera);
    this.controls.target.fromArray(target);
    this.device.setSupply(supplyOn);
    this.device.setConnected(connected);
    this.workpiece.restore(workpiece);
    if (ironInCoffee) {
      this.iron.dip();
      this.iron.release();
    }
    if (probe) this.thermometer.restore(probe, this.iron.group.position);
  }

  updateFlight(seconds) {
    if (!this.flight) return;
    const { from, to } = this.flight;
    this.flight.progress = Math.min(1, this.flight.progress + seconds / this.flight.seconds);
    const eased = THREE.MathUtils.smootherstep(this.flight.progress, 0, 1);
    this.camera.position.lerpVectors(from.camera, to.camera, eased);
    this.controls.target.lerpVectors(from.target, to.target, eased);
    if (this.flight.progress === 1) this.flight = null;
  }

  // Pointer

  hits(event, objects) {
    const { left, top, width, height } = this.stage.getBoundingClientRect();
    this.pointer.set(((event.clientX - left) / width) * 2 - 1, 1 - ((event.clientY - top) / height) * 2);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObjects(objects);
  }

  /** The first thing under the pointer that reacts. */
  target(event) {
    const { device, iron, laptop, mug, thermometer, workpiece } = this;
    const [hit] = this.hits(event, [
      thermometer.probe, mug.group, device.group, iron.group, iron.holder, laptop.group, workpiece.group,
    ]);
    if (!hit) return {};
    const isPartOf = (group) => {
      for (let object = hit.object; object; object = object.parent) if (object === group) return true;
      return false;
    };
    if (isPartOf(thermometer.probe)) return { name: "probe", hit };
    if (isPartOf(iron.group)) return { name: "iron", hit };
    if (hit.object === laptop.screen) return { name: "laptop", hit };
    if (laptop.controlOf(hit.object)) return { name: "laptop control", hit };
    if (isPartOf(device.rocker)) return { name: "switch", hit };
    if (isPartOf(device.plug)) return { name: "plug", hit };
    if (isPartOf(workpiece.battery)) return { name: "battery", hit };
    if (hit.object === device.screen) return { name: "screen", hit };
    return {};
  }

  onDown(event) {
    const { name, hit } = this.target(event);
    if (!name) return;
    if (name === "laptop") {
      this.flyTo("laptop");
      return;
    }
    this.controls.enabled = false;
    this.renderer.domElement.setPointerCapture(event.pointerId);
    this.grabbed = name;
    if (name === "screen") this.act({ press: Device.pixel(hit) });
    if (name === "laptop control") this.laptop.press(hit.object);
    if (name === "iron") {
      this.iron.pickUp();
      this.moveIron(event);
    }
    if (name === "probe") {
      this.thermometer.pickUp();
      this.moveProbe(event);
    }
    if (["switch", "plug", "battery"].includes(name)) this.sound.click();
    if (name === "switch") {
      this.device.setSupply(!this.device.supplyOn);
      this.act({ supplyOn: this.device.supplyOn });
    }
    if (name === "battery") this.workpiece.setBattery(!this.workpiece.hasBattery);
    if (name === "plug") {
      this.device.setConnected(!this.device.connected);
      this.act({ connected: this.device.connected });
    }
  }

  onMove(event) {
    if (this.grabbed === "iron") this.moveIron(event);
    if (this.grabbed === "probe") this.moveProbe(event);
    if (this.grabbed || event.buttons) return;
    const { name } = this.target(event);
    this.renderer.domElement.style.cursor = name ? (name === "iron" || name === "probe" ? "grab" : "pointer") : "";
    if (name === "laptop" && !this.flight) this.usePage(true);
  }

  onUp() {
    if (this.grabbed === "screen") this.act({ release: true });
    if (this.grabbed === "laptop control") this.laptop.release();
    if (this.grabbed === "iron") this.iron.release();
    if (this.grabbed === "probe") this.thermometer.release();
    this.grabbed = null;
    this.controls.enabled = true;
  }

  /** Puts the tip on the surface under the pointer. */
  moveIron(event) {
    const surfaces = [this.desk, this.workpiece.board, this.iron.sponge, this.device.group, this.mug.group];
    const [hit] = this.hits(event, surfaces).filter(({ object }) => object !== this.workpiece.wire);
    if (hit?.object.parent === this.mug.group) this.iron.dip();
    else if (hit) this.iron.target.copy(hit.point);
    if (performance.now() - this.lastShake < SHAKE_INTERVAL_MS) return;
    this.lastShake = performance.now();
    this.act({ shake: true });
  }

  /** Puts the probe on the thing under the pointer; the whole iron leads to its tip. */
  moveProbe(event) {
    const { desk, device, iron, mug, thermometer, workpiece } = this;
    const [hit] = this.hits(event, [desk, workpiece.board, iron.group, iron.holder, device.group, mug.group]);
    if (!hit) return;
    const { object, point } = hit;
    if (object.parent === mug.group) thermometer.moveTo("coffee");
    else if (object.parent === iron.group || object === iron.spring) thermometer.moveTo("tip", iron.group.position);
    else thermometer.moveTo(null, point);
  }

  // Simulation

  temperatureAt(point) {
    if (this.mug.hasTip(point)) return this.mug.celsius;
    if (point.distanceTo(this.iron.group.position) < 0.6) return this.iron.temperature;
    return this.workpiece.temperatureAt(point) ?? ROOM_TEMPERATURE;
  }

  setCooling(name) {
    if (this.cooling === COOLING[name]) return;
    this.cooling = COOLING[name];
    this.act({ cooling: this.cooling });
  }

  get tipOnSponge() {
    const box = new THREE.Box3().setFromObject(this.iron.sponge).expandByScalar(0.15);
    return this.iron.held && box.containsPoint(this.iron.group.position);
  }

  updateSoldering(seconds) {
    const { iron, smoke, workpiece } = this;
    const tip = iron.group.position;
    const { contact, melts, message } = workpiece.update(seconds, iron.held ? tip : null, iron.temperature, smoke);
    const sponge = this.tipOnSponge;
    if (sponge && iron.temperature > 105 && Math.random() < seconds * 55) {
      smoke.puff(tip, { density: 0.32, size: 1.5, life: 1.2, rise: 9, spread: 1.6 });
    }
    this.setCooling(sponge ? "sponge" : contact ? "pad" : "air");
    this.hint(message || this.toolHint);
    const steams = iron.temperature > 105;
    this.sizzling = !steams ? 0 : sponge ? 1 : this.inCoffee ? 0.3 : melts ? 0.2 : 0;
  }

  get toolHint() {
    if (this.thermometer.held) return "Measure the coffee, the tip or a pad. The probe stays in the coffee or on the tip when you let go.";
    if (!this.inCoffee) return "";
    if (this.mug.boils) return "The coffee boils. Please do not drink it.";
    return "The coffee cools the tip. Let go of the iron to leave it in the cup.";
  }

  updateCoffee(seconds) {
    const tip = this.iron.group.position;
    const inCoffee = this.mug.hasTip(tip);
    if (inCoffee !== this.inCoffee) this.act({ inCoffee });
    this.inCoffee = inCoffee;
    this.mug.update(seconds, tip, this.smoke);
  }

  draw(time) {
    this.clock.update(time);
    const seconds = Math.min(this.clock.getDelta(), 0.1);
    this.updateFlight(seconds);
    this.controls.update();
    const plugMoves = this.device.update(seconds);
    const ironMoves = this.iron.update(seconds);
    if (plugMoves || ironMoves || !this.cableReady) {
      this.scene.updateMatrixWorld();
      this.iron.updateCable(this.device.cableStart);
      this.cableReady = true;
    }
    this.laptop.update(seconds);
    this.updateSoldering(seconds);
    this.updateCoffee(seconds);
    this.thermometer.update(seconds, this.iron.group.position, (point) => this.temperatureAt(point));
    const smoky = this.iron.isSmokingHot && !this.inCoffee;
    this.smokySeconds = smoky ? this.smokySeconds + seconds : 0;
    const alarm = this.smokySeconds > ALARM_DELAY_S;
    this.room.update(this.iron.temperature, alarm);
    this.sound.update(seconds, { sizzling: this.sizzling, bubbling: this.mug.bubbling, alarm });
    if (!this.inCoffee) this.iron.smokeTip(this.smoke, seconds);
    const drawingHeight = this.renderer.domElement.height;
    this.smoke.update(seconds, drawingHeight / (2 * Math.tan(THREE.MathUtils.degToRad(FIELD_OF_VIEW / 2))));
    this.renderer.render(this.scene, this.camera);
    this.pageRenderer.render(this.pageScene, this.camera);
  }

  start() {
    this.renderer.setAnimationLoop((time) => this.draw(time));
  }
}
