// Draws numbers as seven-segment digits.

const DIGITS = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", "-": "g", " ": "" };
const LINES = { a: [0, 0, 1, 0], b: [1, 0, 1, 1], c: [1, 1, 1, 2], d: [0, 2, 1, 2], e: [0, 1, 0, 2], f: [0, 0, 0, 1], g: [0, 1, 1, 1] };
const GAP = 0.14;

/** Draws `text` with the top left corner at x, y. A dot or colon uses little space. */
export function drawSegments(context, text, x, y, height, color) {
  const size = height / 2;
  const width = size * 0.95;
  context.strokeStyle = context.fillStyle = color;
  context.lineWidth = height * 0.13;
  context.lineCap = "round";
  for (const character of text) {
    if (character === "." || character === ":") {
      const dots = character === "." ? [height] : [height * 0.3, height * 0.7];
      for (const dot of dots) context.fillRect(x - size * 0.32, y + dot - context.lineWidth / 2, context.lineWidth, context.lineWidth);
      if (character === ":") x += size * 0.25;
      continue;
    }
    for (const segment of DIGITS[character]) {
      const [x1, y1, x2, y2] = LINES[segment];
      const [dx, dy] = [(x2 - x1) * GAP, (y2 - y1) * GAP];
      context.beginPath();
      context.moveTo(x + (x1 + dx) * width, y + (y1 + dy) * size);
      context.lineTo(x + (x2 - dx) * width, y + (y2 - dy) * size);
      context.stroke();
    }
    x += width + size * 0.55;
  }
}
