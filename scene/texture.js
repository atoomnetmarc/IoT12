// Textures that the page draws itself.

import * as THREE from "three";

/** Makes a texture. Its function `redraw` calls `draw` with the drawing context and the other values. */
export function canvasTexture(width, height, draw) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  // A canvas in the memory of the GPU sometimes gives a black texture
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.redraw = (...values) => {
    draw(context, ...values);
    texture.needsUpdate = true;
  };
  return texture;
}
