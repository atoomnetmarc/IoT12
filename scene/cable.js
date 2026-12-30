// A flexible cable that lies on the desk.

import * as THREE from "three";

const DESK_HEIGHT = 0.13; // Top of the mat

export class Cable {
  constructor(radius, color) {
    this.radius = radius;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color, roughness: 0.75 }));
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** A point of the cable on the desk. */
  onDesk(x, z) {
    return new THREE.Vector3(x, DESK_HEIGHT + this.radius, z);
  }

  lay(points) {
    const curve = new THREE.CatmullRomCurve3(points, false, "centripetal").getPoints(70);
    // The curve can go below the surface between its points
    for (const point of curve) point.y = Math.max(point.y, DESK_HEIGHT + this.radius);
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve), 140, this.radius, 9);
  }
}
