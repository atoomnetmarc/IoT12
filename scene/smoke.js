// Smoke: soft particles that rise, grow and fade.

import * as THREE from "three";

const CAPACITY = 900;

const VERTEX = `
  attribute float size;
  attribute float alpha;
  varying float vAlpha;
  uniform float scale;
  void main() {
    vAlpha = alpha;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scale / -view.z;
    gl_Position = projectionMatrix * view;
  }`;
const FRAGMENT = `
  varying float vAlpha;
  uniform vec3 color;
  void main() {
    float distance = length(gl_PointCoord - 0.5) * 2.0;
    float soft = smoothstep(1.0, 0.0, distance);
    gl_FragColor = vec4(color, vAlpha * soft * soft);
  }`;

export class Smoke {
  constructor() {
    this.particles = Array.from({ length: CAPACITY }, () => ({ age: 1, life: 0 }));
    this.next = 0;
    this.time = 0;
    this.geometry = new THREE.BufferGeometry();
    this.attributes = {
      position: new THREE.BufferAttribute(new Float32Array(CAPACITY * 3), 3),
      size: new THREE.BufferAttribute(new Float32Array(CAPACITY), 1),
      alpha: new THREE.BufferAttribute(new Float32Array(CAPACITY), 1),
    };
    for (const [name, attribute] of Object.entries(this.attributes)) this.geometry.setAttribute(name, attribute);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { scale: { value: 1 }, color: { value: new THREE.Color(0xd9dbe0) } },
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  /** Adds one puff. `density` is the opacity, `size` is in centimetres and `spread` is in cm/s. */
  puff(position, { density, size, life, rise = 5, spread = 0.5 }) {
    const random = () => (Math.random() - 0.5) * 2;
    Object.assign(this.particles[this.next], {
      position: position.clone(),
      velocity: new THREE.Vector3(random() * spread, rise * (0.8 + Math.random() * 0.4), random() * spread),
      age: 0,
      life: life * (0.7 + Math.random() * 0.6),
      size: size * (0.7 + Math.random() * 0.6),
      density,
      phase: Math.random() * Math.PI * 2,
    });
    this.next = (this.next + 1) % CAPACITY;
  }

  /** `viewScale` is the height of the drawing in pixels for one unit at distance one. */
  update(seconds, viewScale) {
    this.time += seconds;
    this.material.uniforms.scale.value = viewScale;
    const { position, size, alpha } = this.attributes;
    this.particles.forEach((particle, i) => {
      particle.age += seconds;
      const progress = particle.age / particle.life;
      if (!(progress < 1)) {
        alpha.array[i] = 0;
        return;
      }
      const { velocity, phase } = particle;
      const drift = Math.sin(this.time * 0.9 + phase + particle.position.y * 0.25) * 1.3 * progress;
      particle.position.addScaledVector(velocity, seconds);
      particle.position.x += drift * seconds;
      velocity.multiplyScalar(1 - 0.35 * seconds);
      particle.position.toArray(position.array, i * 3);
      size.array[i] = particle.size * (0.35 + 2.6 * progress);
      alpha.array[i] = particle.density * Math.min(1, progress * 8) * (1 - progress) ** 1.5;
    });
    for (const attribute of Object.values(this.attributes)) attribute.needsUpdate = true;
  }
}
