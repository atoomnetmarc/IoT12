// The laptop: a 3D model with a hole for the screen. The page behind the hole is a real browser frame.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CSS3DObject } from "three/addons/renderers/CSS3DRenderer.js";

const SIZE = { width: 33, depth: 22.5, thickness: 1.2 };
const SCREEN = { width: 30.4, height: 19 };
const LID_HEIGHT = 21.5;
const LID_ANGLE = THREE.MathUtils.degToRad(17);
const PAGE_WIDTH = 1200;

function keyboardTexture() {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1024, height: 700 });
  const context = canvas.getContext("2d");
  context.fillStyle = "#9da2a9";
  context.fillRect(0, 0, 1024, 700);
  context.fillStyle = "#23262b";
  for (let row = 0; row < 5; row++) {
    for (let key = 0; key < 14; key++) {
      const isSpace = row === 4 && key > 3 && key < 9;
      if (isSpace && key > 4) continue;
      context.beginPath();
      context.roundRect(62 + key * 65, 50 + row * 66, isSpace ? 316 : 56, 56, 8);
      context.fill();
    }
  }
  context.fillStyle = "#8b9097";
  context.beginPath();
  context.roundRect(330, 420, 364, 240, 14);
  context.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export class Laptop {
  /** @param {HTMLElement} page element on the screen, 1200 pixels wide */
  constructor(page) {
    const metal = new THREE.MeshStandardMaterial({ color: 0x9da2a9, roughness: 0.4, metalness: 0.6 });
    const black = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.3 });
    this.group = new THREE.Group();
    this.group.position.set(-30, 0, 2);
    this.group.rotation.y = THREE.MathUtils.degToRad(27);

    const base = new THREE.Mesh(new RoundedBoxGeometry(SIZE.width, SIZE.thickness, SIZE.depth, 4, 0.4), metal);
    base.position.y = SIZE.thickness / 2 + 0.1;
    const keyboard = new THREE.Mesh(
      new THREE.PlaneGeometry(SIZE.width - 1.4, SIZE.depth - 1.4),
      new THREE.MeshStandardMaterial({ map: keyboardTexture(), roughness: 0.5, metalness: 0.2 }),
    );
    keyboard.rotation.x = -Math.PI / 2;
    keyboard.position.y = SIZE.thickness + 0.11;

    const lid = new THREE.Group();
    lid.position.set(0, SIZE.thickness, -SIZE.depth / 2);
    lid.rotation.x = -LID_ANGLE;
    const cover = new THREE.Mesh(new RoundedBoxGeometry(SIZE.width, LID_HEIGHT, 0.6, 4, 0.28), metal);
    cover.position.set(0, LID_HEIGHT / 2, -0.32);
    const bezel = new THREE.Mesh(new THREE.PlaneGeometry(SIZE.width - 0.7, LID_HEIGHT - 0.7), black);
    bezel.position.set(0, LID_HEIGHT / 2, 0);

    // Clears the drawing, so that the page behind it shows
    this.screen = new THREE.Mesh(
      new THREE.PlaneGeometry(SCREEN.width, SCREEN.height),
      new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0, blending: THREE.NoBlending }),
    );
    this.screen.position.set(0, LID_HEIGHT / 2 + 0.2, 0.03);
    lid.add(cover, bezel, this.screen);
    this.group.add(base, keyboard, lid);
    for (const mesh of [base, keyboard, cover]) mesh.castShadow = mesh.receiveShadow = true;

    this.page = new CSS3DObject(page);
    this.group.updateMatrixWorld(true);
    this.screen.matrixWorld.decompose(this.page.position, this.page.quaternion, this.page.scale);
    this.page.scale.setScalar(SCREEN.width / PAGE_WIDTH);
  }

  /** The middle of the screen and the direction that it faces. */
  get view() {
    return {
      center: this.screen.getWorldPosition(new THREE.Vector3()),
      normal: this.screen.getWorldDirection(new THREE.Vector3()),
      height: SCREEN.height,
      width: SCREEN.width,
    };
  }
}
