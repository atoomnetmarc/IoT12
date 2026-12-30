// The desk, with a mat and a lamp.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { canvasTexture } from "./texture.js";

const LAMP_HEAD = new THREE.Vector3(4, 41, 4);

function woodTexture() {
  const texture = canvasTexture(2048, 1024, (context) => {
    context.fillStyle = "#6f4a2d";
    context.fillRect(0, 0, 2048, 1024);
    for (let i = 0; i < 1500; i++) {
      const y = Math.random() * 1024;
      context.strokeStyle = `rgba(${Math.random() < 0.6 ? "38, 20, 9" : "190, 140, 92"}, ${Math.random() * 0.13})`;
      context.lineWidth = 0.6 + Math.random() * 2.4;
      context.beginPath();
      context.moveTo(0, y);
      const wave = Math.random() * 14;
      context.bezierCurveTo(600, y + wave, 1300, y - wave, 2048, y + wave * 0.6);
      context.stroke();
    }
    context.fillStyle = "rgba(20, 10, 4, 0.55)";
    for (const y of [340, 682]) context.fillRect(0, y, 2048, 3);
  });
  texture.redraw();
  return texture;
}

function matTexture() {
  const texture = canvasTexture(1200, 760, (context) => {
    context.fillStyle = "#27507a";
    context.fillRect(0, 0, 1200, 760);
    context.strokeStyle = "rgba(255, 255, 255, 0.13)";
    context.lineWidth = 2;
    for (let x = 20; x < 1200; x += 40) context.strokeRect(x, 20, 0, 720);
    for (let y = 20; y < 760; y += 40) context.strokeRect(20, y, 1160, 0);
  });
  texture.redraw();
  return texture;
}

const shadowed = (mesh) => {
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

function lamp() {
  const material = new THREE.MeshStandardMaterial({ color: 0xc8502a, roughness: 0.4, metalness: 0.2 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xaeb3ba, roughness: 0.3, metalness: 0.9 });
  const group = new THREE.Group();
  const foot = new THREE.Vector3(12, 1, -20);
  const elbow = new THREE.Vector3(26, 28, -21);
  const arm = (from, to) => {
    const mesh = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, from.distanceTo(to), 14), steel));
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    return mesh;
  };
  const base = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(6, 6.5, 2, 48), material));
  base.position.copy(foot);
  const joint = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), steel);
  joint.position.copy(elbow);
  const shade = new THREE.Mesh(
    new THREE.LatheGeometry([[1.2, 4], [2, 3.6], [5.5, -2.6]].map(([r, y]) => new THREE.Vector2(r, y)), 48),
    new THREE.MeshStandardMaterial({ color: 0xc8502a, roughness: 0.4, side: THREE.DoubleSide }),
  );
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff0d0 }));
  shade.position.copy(LAMP_HEAD);
  bulb.position.copy(LAMP_HEAD);
  group.add(base, arm(foot, elbow), joint, arm(elbow, LAMP_HEAD.clone().add(new THREE.Vector3(0, 3.6, 0))), shade, bulb);
  return group;
}

export function createDesk() {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.55 });
  const top = shadowed(new THREE.Mesh(new RoundedBoxGeometry(150, 3, 80, 3, 0.6), wood));
  top.position.set(0, -1.5, 5);

  const mat = shadowed(new THREE.Mesh(new RoundedBoxGeometry(48, 0.2, 30, 2, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x27507a, roughness: 0.85 })));
  mat.position.set(9, 0.02, 20);
  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(47.6, 29.6),
    new THREE.MeshStandardMaterial({ map: matTexture(), roughness: 0.85 }),
  );
  print.rotation.x = -Math.PI / 2;
  print.position.set(9, 0.125, 20);
  print.receiveShadow = true;

  group.add(top, mat, print, lamp());
  return group;
}

/** The light of the desk lamp and some light of the room. */
export function createLights() {
  const spot = new THREE.SpotLight(0xffe2b8, 5200, 150, 1.12, 0.65, 2);
  spot.position.copy(LAMP_HEAD).add(new THREE.Vector3(0, 0.5, 0));
  spot.target.position.set(4, 0, 9);
  spot.castShadow = true;
  spot.shadow.mapSize.set(2048, 2048);
  spot.shadow.camera.near = 8;
  spot.shadow.camera.far = 90;
  spot.shadow.bias = -0.0004;
  spot.shadow.normalBias = 0.03;
  const window = new THREE.DirectionalLight(0xbcd2ff, 0.9);
  window.position.set(-40, 45, 60);
  return [spot, spot.target, window];
}
