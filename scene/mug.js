// The cup of coffee, with steam and bubbles.

import * as THREE from "three";

const POSITION = new THREE.Vector3(32, 0, 5);
const INNER_RADIUS = 3.6;
const LEVEL = 4.2; // Height of the coffee
const RIM = 5.3;
const DIP = { back: 2.1, height: 2.2 }; // Place of the tip, so that the iron leans on the rim
const BUBBLES = 90;
const DROPS = 24;
const GRAVITY = 160; // cm/s2, lower than in reality to keep the drops visible
const BOILING = 0.6;

const material = (color, roughness, more) => new THREE.MeshStandardMaterial({ color, roughness, ...more });

export class Mug {
  constructor() {
    this.bubbling = 0;
    this.celsius = 0;
    this.steamDebt = 0;
    this.group = new THREE.Group();
    this.group.position.copy(POSITION);

    const profile = [[0, 0.3], [2.8, 0.3], [3, 0], [3.4, 0.4], [4, 2.2], [4, 5.2], [3.8, RIM], [INNER_RADIUS, 5.1], [INNER_RADIUS, 0.9], [0, 0.9]];
    const china = material(0xe9e4d8, 0.35);
    const cup = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 48), china);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.4, 14, 30, Math.PI), china);
    handle.rotation.set(0, -0.5, -Math.PI / 2);
    handle.position.set(3.4, 2.9, 1.8);
    cup.castShadow = cup.receiveShadow = handle.castShadow = true;

    const coffee = new THREE.Mesh(new THREE.CircleGeometry(INNER_RADIUS, 48), material(0x2a1408, 0.15));
    const foam = new THREE.Mesh(new THREE.RingGeometry(INNER_RADIUS - 0.35, INNER_RADIUS, 48), material(0x8a5a2c, 0.6));
    coffee.rotation.x = foam.rotation.x = -Math.PI / 2;
    coffee.position.y = LEVEL;
    foam.position.y = LEVEL + 0.01;

    const bubble = material(0x9a6836, 0.12, { transparent: true, opacity: 0.8 });
    this.bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), bubble, BUBBLES);
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), material(0x4a260f, 0.2), DROPS);
    this.bubbles.frustumCulled = this.drops.frustumCulled = false;
    this.bubbleStates = Array.from({ length: BUBBLES }, () => ({ age: 1, life: 0 }));
    this.dropStates = Array.from({ length: DROPS }, () => ({ position: new THREE.Vector3(), velocity: new THREE.Vector3() }));
    this.group.add(cup, handle, coffee, foam, this.bubbles, this.drops);
  }

  get boils() {
    return this.bubbling > BOILING;
  }

  isInside({ x, z }) {
    return Math.hypot(x - POSITION.x, z - POSITION.z) < INNER_RADIUS;
  }

  hasTip(tip) {
    return this.isInside(tip) && tip.y < LEVEL;
  }

  /** The place of the tip for an iron with this direction. */
  dipPoint(axis) {
    const sideways = new THREE.Vector3(axis.x, 0, axis.z).normalize();
    return POSITION.clone().addScaledVector(sideways, -DIP.back).setY(DIP.height);
  }

  /** Leads an iron over the rim, not through the wall. Changes `goal`. */
  avoidWall(position, goal) {
    if (this.isInside(position) === this.isInside(goal)) return;
    goal.y = RIM + 3;
    if (position.y < RIM + 1) goal.set(position.x, goal.y, position.z);
  }

  update(seconds, tip, smoke) {
    this.updateBubbles(seconds, tip);
    this.updateDrops(seconds);
    this.steamDebt += seconds * (3 * THREE.MathUtils.smoothstep(this.celsius, 40, 85) + 45 * this.bubbling);
    for (; this.steamDebt >= 1; this.steamDebt--) {
      const settings = { density: 0.1 + 0.16 * this.bubbling, size: 1.3 + 1.6 * this.bubbling, life: 2.2, rise: 5 + 5 * this.bubbling, spread: 0.6 };
      smoke.puff(this.surfacePoint(0.8).add(POSITION), settings);
    }
  }

  /** A random place on the coffee within a share of its radius. */
  surfacePoint(share) {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * INNER_RADIUS * share;
    return new THREE.Vector3(Math.cos(angle) * radius, LEVEL, Math.sin(angle) * radius);
  }

  updateBubbles(seconds, tip) {
    const matrix = new THREE.Matrix4();
    const wanted = BUBBLES * this.bubbling;
    this.bubbleStates.forEach((bubble, i) => {
      bubble.age += seconds;
      if (bubble.age >= bubble.life && i < wanted) this.renewBubble(bubble, tip);
      const progress = bubble.age / bubble.life;
      const size = progress < 1 ? bubble.size * Math.sin(Math.min(1, progress * 1.3) * Math.PI / 2) : 0;
      matrix.makeScale(size, size * 0.75, size);
      if (bubble.place) matrix.setPosition(bubble.place);
      this.bubbles.setMatrixAt(i, matrix);
    });
    this.bubbles.instanceMatrix.needsUpdate = true;
  }

  /** The first bubbles rise at the tip; boiling coffee has them everywhere. */
  renewBubble(bubble, tip) {
    const place = this.surfacePoint(0.88);
    if (!this.boils) {
      const atTip = tip.clone().sub(POSITION).setY(LEVEL);
      place.lerp(atTip, 0.8 * (1 - this.bubbling / BOILING));
    }
    const size = (0.1 + Math.random() * 0.2) * (1 + 1.1 * this.bubbling);
    Object.assign(bubble, { place, size, age: 0, life: 0.2 + Math.random() * 0.5 });
    if (this.boils && Math.random() < 0.12) this.splash(place);
  }

  splash(place) {
    const drop = this.dropStates.find(({ position }) => position.y < LEVEL);
    if (!drop) return;
    drop.position.copy(place);
    // Towards the middle, so that the desk stays clean
    drop.velocity.set(-place.x * 1.5, 18 + Math.random() * 14, -place.z * 1.5);
  }

  updateDrops(seconds) {
    const matrix = new THREE.Matrix4();
    this.dropStates.forEach(({ position, velocity }, i) => {
      if (position.y >= LEVEL) {
        velocity.y -= GRAVITY * seconds;
        position.addScaledVector(velocity, seconds);
      }
      this.drops.setMatrixAt(i, matrix.makeTranslation(position));
    });
    this.drops.instanceMatrix.needsUpdate = true;
  }
}
