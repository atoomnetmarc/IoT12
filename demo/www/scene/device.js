// The IoT12 itself: the FreeCAD assembly with a working screen, power switch and connector.
//
// The model has the coordinates of the assembly in millimetres: x to the right, y to the back and
// z up. The scene is in centimetres with y up.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const SCREEN = { width: 320, height: 240 };
const MODEL_SCALE = 0.1;
const FEET_HEIGHT = 0.2;

// The active area of the display, in millimetres in the assembly
const ACTIVE_AREA = { size: [57.6, 43.2], center: [0, -76.05, 54.8], tilt: THREE.MathUtils.degToRad(20) };
const SWITCH = { center: [35, -88.4, 15], radius: 6.9, tilt: 0.16 };
const CONNECTOR = [-35, -92, 15];
const PLUG_TRAVEL = 2.6;

const MATERIALS = {
  case: { color: 0x2b2e33, roughness: 0.62 },
  lid: { color: 0x2b2e33, roughness: 0.62 },
  clamp: { color: 0x2b2e33, roughness: 0.62 },
  bracket: { color: 0x2b2e33, roughness: 0.62 },
  pcb: { color: 0x146b3a, roughness: 0.42 },
  chip: { color: 0x1b1c1f, roughness: 0.5 },
  black: { color: 0x141518, roughness: 0.55 },
  jst: { color: 0xe9e4d4, roughness: 0.6 },
  smd: { color: 0x24262b, roughness: 0.4 },
  smdcap: { color: 0xa98a5e, roughness: 0.5 },
  capacitor: { color: 0xc3c7cc, roughness: 0.3, metalness: 0.7 },
  led: { color: 0xf2f0e6, roughness: 0.3 },
  relay: { color: 0x2462b5, roughness: 0.45 },
  varistor: { color: 0x2c6fb0, roughness: 0.5 },
  psu: { color: 0x26282c, roughness: 0.5 },
  metal: { color: 0xc9ccd1, roughness: 0.3, metalness: 0.9 },
  screw: { color: 0x1a1b1e, roughness: 0.35, metalness: 0.7 },
  gx12: { color: 0xc4c8cd, roughness: 0.28, metalness: 0.9 },
  socket: { color: 0x17181b, roughness: 0.5 },
  switch: { color: 0x17181b, roughness: 0.45 },
  speaker: { color: 0x3a3c40, roughness: 0.7 },
  tft: { color: 0x1d1f23, roughness: 0.35 },
};
const PRINTED = ["case", "lid", "clamp", "bracket"];

/** Changes assembly millimetres into scene centimetres. */
const toScene = ([x, y, z]) => new THREE.Vector3(x, z, -y).multiplyScalar(MODEL_SCALE);

export class Device {
  constructor() {
    this.group = new THREE.Group();
    this.group.position.y = FEET_HEIGHT;
    this.materials = {};
    this.supplyOn = true;
    this.connected = true;
    this.plugOffset = 0;
    this.createScreen();
    this.createSwitch();
    this.createPlug();
    this.createFeet();
  }

  async load() {
    const { scene } = await new GLTFLoader().loadAsync("assets/iot12.glb");
    scene.rotation.x = -Math.PI / 2;
    scene.scale.setScalar(MODEL_SCALE);
    scene.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const name = mesh.name;
      mesh.material = new THREE.MeshStandardMaterial(MATERIALS[name]);
      mesh.castShadow = PRINTED.includes(name);
      mesh.receiveShadow = true;
      this.materials[name] = mesh.material;
    });
    this.group.add(scene);
    this.model = scene;
  }

  createScreen() {
    this.canvas = Object.assign(document.createElement("canvas"), SCREEN);
    this.context = this.canvas.getContext("2d");
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.context.fillRect(0, 0, SCREEN.width, SCREEN.height);
    const [width, height] = ACTIVE_AREA.size.map((size) => size * MODEL_SCALE);
    this.screen = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }),
    );
    this.screen.position.copy(toScene(ACTIVE_AREA.center));
    this.screen.rotation.x = -ACTIVE_AREA.tilt;
    this.group.add(this.screen);
  }

  createSwitch() {
    const canvas = Object.assign(document.createElement("canvas"), { width: 128, height: 128 });
    const context = canvas.getContext("2d");
    context.fillStyle = "#a01c14";
    context.fillRect(0, 0, 128, 128);
    context.fillStyle = "#fff";
    context.fillRect(60, 18, 8, 28);
    context.strokeStyle = "#fff";
    context.lineWidth = 7;
    context.beginPath();
    context.arc(64, 94, 13, 0, Math.PI * 2);
    context.stroke();
    const face = new THREE.CanvasTexture(canvas);
    face.colorSpace = THREE.SRGBColorSpace;

    const radius = SWITCH.radius * MODEL_SCALE;
    this.rocker = new THREE.Group();
    this.rocker.position.copy(toScene(SWITCH.center));
    this.rockerFace = new THREE.MeshStandardMaterial({ map: face, emissiveMap: face, roughness: 0.3 });
    const front = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), this.rockerFace);
    front.position.z = 0.16;
    const side = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 0.5, 40),
      new THREE.MeshStandardMaterial({ color: 0x5a100c, roughness: 0.4 }),
    );
    side.rotation.x = Math.PI / 2;
    side.position.z = -0.1;
    this.rocker.add(front, side);
    this.group.add(this.rocker);
    this.setSupply(true);
  }

  createPlug() {
    const metal = new THREE.MeshStandardMaterial({ color: 0xc4c8cd, roughness: 0.28, metalness: 0.9 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.8 });
    const profile = [[0, 0], [0.72, 0], [0.72, 0.9], [0.62, 1], [0.62, 1.9], [0.5, 2.1], [0, 2.1]];
    const body = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 32), metal);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.5, 20), rubber);
    sleeve.position.y = 2.8;
    this.plug = new THREE.Group();
    this.plug.add(body, sleeve);
    this.plug.traverse((mesh) => { mesh.castShadow = true; });
    this.plug.rotation.x = Math.PI / 2;
    this.plugHome = toScene(CONNECTOR);
    this.group.add(this.plug);
  }

  createFeet() {
    const material = new THREE.MeshStandardMaterial({ color: 0x0d0d0e, roughness: 0.9 });
    for (const [x, y] of [[-42, -76], [42, -76], [-42, 46], [42, 46]]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.2, FEET_HEIGHT, 1.2), material);
      foot.position.copy(toScene([x, y, -1]));
      this.group.add(foot);
    }
  }

  showScreen(rgba) {
    this.context.putImageData(new ImageData(rgba, SCREEN.width, SCREEN.height), 0, 0);
    this.texture.needsUpdate = true;
  }

  setBacklight(level) {
    this.screen.material.color.setScalar(level);
  }

  /** Changes the place of a ray hit into a pixel of the display. */
  static pixel({ uv }) {
    return { x: uv.x * (SCREEN.width - 1), y: (1 - uv.y) * (SCREEN.height - 1) };
  }

  setSupply(on) {
    this.supplyOn = on;
    this.rocker.rotation.x = on ? -SWITCH.tilt : SWITCH.tilt; // The upper side goes in when it is on
    this.rockerFace.emissive.set(on ? 0xffffff : 0x000000);
    this.rockerFace.emissiveIntensity = 0.8;
  }

  setConnected(connected) {
    this.connected = connected;
  }

  setXray(on) {
    for (const name of PRINTED) {
      Object.assign(this.materials[name], { transparent: on, opacity: on ? 0.13 : 1, depthWrite: !on, needsUpdate: true });
    }
  }

  /** Moves the plug. Returns true while it moves. */
  update(seconds) {
    const target = this.connected ? 0 : PLUG_TRAVEL;
    const step = (target - this.plugOffset) * Math.min(1, seconds * 9);
    this.plugOffset += step;
    this.plug.position.copy(this.plugHome);
    this.plug.position.z += this.plugOffset;
    return Math.abs(step) > 1e-4;
  }

  /** End of the plug in the scene, where the cable starts. */
  get cableStart() {
    return this.plug.localToWorld(new THREE.Vector3(0, 3.5, 0));
  }
}
