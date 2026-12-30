// A thermometer with an LCD and a loose probe.
//
// The origin of the probe is its point; the probe points along its y axis.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Cable } from "./cable.js";
import { drawSegments } from "./segments.js";

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const HELD_AXIS = new THREE.Vector3(0.45, 0.95, -0.4).normalize();
const REST_AXIS = new THREE.Vector3(0.2, 0.045, 1).normalize();
const METER_POSITION = new THREE.Vector3(26, 0, -8);
const METER_ANGLE = -0.12;
const REST_POINT = new THREE.Vector3(33, 0.35, -17);
const PROBE_LENGTH = 15;
const ROOM = 21.5;
const RESPONSE_S = 0.7;
const DISPLAY_INTERVAL_S = 0.4;
const LCD = { width: 256, height: 128 };

export class Thermometer {
  /** @param {Mug} mug the probe goes over its rim */
  constructor(mug) {
    this.mug = mug;
    this.held = false;
    this.place = null; // "coffee" or "tip" when the visitor leaves the probe there
    this.celsius = ROOM;
    this.untilDisplay = 0;
    this.target = REST_POINT.clone();
    this.group = new THREE.Group();
    this.createMeter();
    this.createProbe();
    this.cable = new Cable(0.13, 0xd9a514);
    this.group.add(this.meter, this.probe, this.cable.mesh);
  }

  createMeter() {
    const material = (color, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
    this.meter = new THREE.Group();
    const body = new THREE.Mesh(new RoundedBoxGeometry(6.4, 2, 11, 4, 0.6), material(0xf0b81c));
    const face = new THREE.Mesh(new RoundedBoxGeometry(5.4, 0.3, 9.8, 3, 0.14), material(0x24272c));
    body.position.y = 1;
    face.position.y = 2;
    body.castShadow = body.receiveShadow = true;

    this.canvas = Object.assign(document.createElement("canvas"), LCD);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    const lcd = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.4), new THREE.MeshBasicMaterial({ map: this.texture }));
    lcd.rotation.x = -Math.PI / 2;
    lcd.position.set(0, 2.17, -2.8);
    this.meter.add(body, face, lcd);
    for (const [x, z, color] of [[-1.4, 0.8, 0xc23a2b], [1.4, 0.8, 0x4c525b], [-1.4, 2.8, 0x4c525b], [1.4, 2.8, 0x4c525b]]) {
      const key = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.3, 1.2, 3, 0.14), material(color));
      key.position.set(x, 2.2, z);
      this.meter.add(key);
    }
    this.meter.position.copy(METER_POSITION);
    this.meter.rotation.y = METER_ANGLE;
  }

  createProbe() {
    const steel = new THREE.MeshStandardMaterial({ color: 0xc4c8ce, roughness: 0.25, metalness: 0.95 });
    const plastic = new THREE.MeshStandardMaterial({ color: 0xe0a916, roughness: 0.6 });
    const lathe = (points, material) => new THREE.Mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 24), material);
    this.probe = new THREE.Group();
    this.probe.add(
      lathe([[0, 0], [0.1, 0.25], [0.1, 8.5]], steel),
      lathe([[0.1, 8.3], [0.42, 8.4], [0.48, 9], [0.4, 9.6], [0.46, 14.2], [0.2, PROBE_LENGTH], [0, PROBE_LENGTH]], plastic),
      new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.9, 11).translate(0, 9.5, 0), new THREE.MeshBasicMaterial({ visible: false })),
    );
    for (const part of this.probe.children) part.castShadow = part.material.visible;
    this.probe.position.copy(REST_POINT);
    this.probe.quaternion.setFromUnitVectors(Y_AXIS, REST_AXIS);
  }

  pickUp() {
    this.held = true;
    this.place = null;
  }

  /** Moves the point to the coffee, the tip or another point. */
  moveTo(place, point) {
    this.goal = place;
    this.target.copy(place === "coffee" ? this.mug.dipPoint(HELD_AXIS) : point);
  }

  /** The probe stays in the coffee or on the tip, and goes back from any other place. */
  release() {
    this.held = false;
    this.place = this.goal;
    if (!this.place) this.target.copy(REST_POINT);
  }

  /** Puts the probe back where the visitor left it. */
  restore(place, tip) {
    this.moveTo(place, tip);
    this.release();
  }

  /** Shows the temperature of the thing at the point. `temperatureAt` gives it in degrees Celsius. */
  update(seconds, tip, temperatureAt) {
    if (this.place === "tip") this.target.copy(tip);
    this.move(seconds);
    const measured = temperatureAt(this.probe.position);
    this.celsius += (measured - this.celsius) * (1 - Math.exp(-seconds / RESPONSE_S));
    this.untilDisplay -= seconds;
    if (this.untilDisplay > 0) return;
    this.untilDisplay = DISPLAY_INTERVAL_S;
    this.draw();
  }

  move(seconds) {
    const { position, quaternion } = this.probe;
    const free = !this.held && !this.place;
    if (this.cableReady && position.distanceTo(this.target) < 0.01) return;
    const approach = 1 - Math.exp(-seconds * (free ? 7 : 22));
    const goal = this.target.clone();
    this.mug.avoidWall(position, goal);
    position.lerp(goal, approach);
    quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(Y_AXIS, free ? REST_AXIS : HELD_AXIS), approach);
    this.layCable();
    this.cableReady = true;
  }

  layCable() {
    this.group.updateMatrixWorld();
    const { cable, meter, probe } = this;
    const start = meter.localToWorld(new THREE.Vector3(0, 1, -5.4));
    const end = probe.localToWorld(new THREE.Vector3(0, PROBE_LENGTH, 0));
    const axis = Y_AXIS.clone().applyQuaternion(probe.quaternion);
    cable.lay([
      start,
      meter.localToWorld(new THREE.Vector3(0.4, 0.6, -7.5)),
      cable.onDesk(start.x + 7, start.z - 7),
      cable.onDesk(start.x + 14, Math.min(end.z, start.z + 8)),
      end.clone().addScaledVector(axis, 1.8),
      end,
    ]);
  }

  draw() {
    const context = this.canvas.getContext("2d");
    context.fillStyle = "#a9b89a";
    context.fillRect(0, 0, LCD.width, LCD.height);
    drawSegments(context, this.celsius.toFixed(1).padStart(5), 16, 28, 74, "#1a2118");
    context.font = "600 26px system-ui";
    context.fillText("°C", 218, 40);
    context.font = "600 15px system-ui";
    context.fillText("TYPE K", 16, 18);
    this.texture.needsUpdate = true;
  }
}
