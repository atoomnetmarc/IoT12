// The soldering iron, its holder with a wet sponge and its cable.
//
// The origin of the iron is the end of the tip; the iron points along its y axis.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Cable } from "./cable.js";

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const HELD_AXIS = new THREE.Vector3(0.5, 0.95, 0.62).normalize();
const REST_AXIS = new THREE.Vector3(0.32, 0.72, 0.62).normalize();
const HOLDER_POSITION = new THREE.Vector3(16.5, 0, 0);
const REST_TIP = new THREE.Vector3(0, 3.2, -1.2);
const IRON_LENGTH = 16.2;

const SMOKE_START = 180;
const SMOKE_FULL = 430;
const TMAX = 435; // The end of the tip gets this hot at the maximum setpoint of 450 degrees

const lathe = (points, material) => {
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 36), material);
  mesh.castShadow = true;
  return mesh;
};

export class Iron {
  /** @param {Mug} mug the iron goes over its rim */
  constructor(mug) {
    this.mug = mug;
    this.held = false;
    this.standing = false; // In the coffee, without a hand
    this.temperature = 20;
    this.target = new THREE.Vector3();
    this.smokeDebt = 0;
    this.createIron();
    this.createHolder();
    this.cable = new Cable(0.23, 0x1a1b1e);
    this.goToRest(true);
  }

  createIron() {
    const steel = new THREE.MeshStandardMaterial({ color: 0xb9bdc3, roughness: 0.3, metalness: 0.95 });
    this.tipMaterial = new THREE.MeshStandardMaterial({ color: 0xd4d7db, roughness: 0.22, metalness: 0.95 });
    const plastic = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.5 });
    const grip = new THREE.MeshStandardMaterial({ color: 0x1f4f8f, roughness: 0.85 });

    this.group = new THREE.Group();
    this.group.add(
      lathe([[0, 0], [0.045, 0.02], [0.24, 1.25], [0.26, 1.5]], this.tipMaterial),
      lathe([[0.26, 1.5], [0.275, 1.55], [0.275, 5.2]], steel),
      lathe([[0.275, 5], [0.5, 5], [0.62, 5.3], [0.62, 5.7], [0.72, 5.8]], plastic),
      lathe([[0.72, 5.8], [0.86, 6.1], [0.8, 6.9], [0.78, 8.6], [0.84, 9.5], [0.78, 9.8]], grip),
      lathe([[0.78, 9.8], [0.82, 9.9], [0.82, 14.2], [0.6, 14.6], [0.34, 14.7], [0.3, IRON_LENGTH], [0, IRON_LENGTH]], plastic),
    );
    // A wide invisible shape makes the iron easy to pick up
    this.grabArea = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.2, 12), new THREE.MeshBasicMaterial({ visible: false }));
    this.grabArea.position.y = 9.5;
    this.group.add(this.grabArea);
  }

  createHolder() {
    const metal = new THREE.MeshStandardMaterial({ color: 0x8f959d, roughness: 0.35, metalness: 0.9 });
    const base = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.55, metalness: 0.3 });
    this.holder = new THREE.Group();
    this.holder.position.copy(HOLDER_POSITION);

    const plate = new THREE.Mesh(new RoundedBoxGeometry(8.4, 1.4, 14, 4, 0.5), base);
    plate.position.set(0, 0.7, 1.5);

    const points = Array.from({ length: 200 }, (_, i) => {
      const turn = (i / 199) * Math.PI * 2 * 8.5;
      const height = (i / 199) * 6.4;
      const radius = 0.72 + 0.09 * height;
      return new THREE.Vector3(Math.cos(turn) * radius, height, Math.sin(turn) * radius);
    });
    this.spring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 420, 0.11, 7), metal);
    this.spring.position.copy(REST_TIP).addScaledVector(REST_AXIS, -0.7);
    this.spring.quaternion.setFromUnitVectors(Y_AXIS, REST_AXIS);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 4.4, 16), metal);
    post.position.set(0, 2.6, -2.2);
    post.rotation.x = 0.12;

    this.sponge = new THREE.Mesh(
      new RoundedBoxGeometry(6, 0.9, 4, 3, 0.25),
      new THREE.MeshStandardMaterial({ color: 0xe5b532, roughness: 1 }),
    );
    this.sponge.position.set(0, 1.55, 6);

    this.holder.add(plate, this.spring, post, this.sponge);
    this.holder.traverse((mesh) => { mesh.castShadow = mesh.receiveShadow = true; });
    this.restTip = this.holder.localToWorld(REST_TIP.clone());
  }

  /** Lays the cable from the connector over the desk to the end of the handle. */
  updateCable(start) {
    const end = this.group.localToWorld(new THREE.Vector3(0, IRON_LENGTH, 0));
    const axis = Y_AXIS.clone().applyQuaternion(this.group.quaternion);
    const { cable } = this;
    cable.lay([
      start,
      start.clone().add(new THREE.Vector3(0, -0.5, 1.6)),
      cable.onDesk(start.x + 2.5, start.z + 3.6),
      cable.onDesk(start.x + 13, start.z + 1.6),
      cable.onDesk(end.x + 5, Math.max(start.z + 3, end.z - 3)),
      end.clone().addScaledVector(axis, 2.2).add(new THREE.Vector3(1.2, -0.6, 0.6)),
      end,
    ]);
  }

  pickUp() {
    this.held = true;
    this.standing = false;
  }

  dip() {
    this.target.copy(this.mug.dipPoint(HELD_AXIS));
  }

  /** Lets go of the iron: it stays in the coffee or goes to its holder. */
  release() {
    if (this.mug.isInside(this.target)) {
      this.held = false;
      this.standing = true;
    } else {
      this.goToRest();
    }
  }

  goToRest(immediately = false) {
    this.held = false;
    this.target.copy(this.restTip);
    if (immediately) {
      this.group.position.copy(this.restTip);
      this.group.quaternion.setFromUnitVectors(Y_AXIS, REST_AXIS);
    }
  }

  /** Moves the iron towards its target. Returns true while it moves. */
  update(seconds) {
    const { position, quaternion } = this.group;
    const distance = position.distanceTo(this.target);
    const approach = 1 - Math.exp(-seconds * (this.held || this.standing ? 22 : 7));
    const free = !this.held && !this.standing;
    // On the way back the iron goes over the edge of the holder
    const goal = this.target.clone();
    const sideways = Math.hypot(position.x - goal.x, position.z - goal.z);
    if (free) goal.addScaledVector(REST_AXIS, Math.min(9, sideways * 0.8));
    this.mug.avoidWall(position, goal);
    position.lerp(goal, approach);
    const orientation = new THREE.Quaternion().setFromUnitVectors(Y_AXIS, free ? REST_AXIS : HELD_AXIS);
    quaternion.slerp(orientation, approach);
    return distance > 0.01;
  }

  setTemperature(celsius) {
    this.temperature = celsius;
    // Hot steel gets a straw colour first and then a blue one
    const straw = THREE.MathUtils.smoothstep(celsius, 200, 300);
    const blue = THREE.MathUtils.smoothstep(celsius, 300, 400);
    this.tipMaterial.color.set(0xd4d7db).lerp(new THREE.Color(0xc9a25e), straw * 0.7).lerp(new THREE.Color(0x6f7fa8), blue * 0.6);
    const glow = THREE.MathUtils.smoothstep(celsius, 400, 450);
    this.tipMaterial.emissive.setRGB(1.6 * glow, 0.28 * glow, 0.03 * glow);
  }

  get isSmokingHot() {
    return this.temperature >= TMAX;
  }

  /** A thin thread of smoke from 180 degrees, and far too much at the maximum temperature. */
  smokeTip(smoke, seconds) {
    if (this.temperature < SMOKE_START) return;
    const heat = THREE.MathUtils.clamp((this.temperature - SMOKE_START) / (SMOKE_FULL - SMOKE_START), 0, 1);
    this.smokeDebt += seconds * (this.isSmokingHot ? 140 : 7 + 16 * heat);
    const settings = this.isSmokingHot
      ? { density: 0.5, size: 7, life: 5, rise: 11, spread: 3.4 }
      : { density: 0.14 + 0.2 * heat, size: 0.55 + 0.5 * heat, life: 1.8 + heat, rise: 4.5, spread: 0.18 };
    for (; this.smokeDebt >= 1; this.smokeDebt--) smoke.puff(this.group.position, settings);
  }
}
