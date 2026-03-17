/**
 * generate-icons.js — Creates PNG icons at 16/32/48/128 sizes
 * using Canvas2D and node-canvas.
 * Run: node generate-icons.js
 */
const { createCanvas } = require('canvas');
const fs = require('fs');
const path = require('path');

const sizes = [16, 32, 48, 128];
const outDir = path.join(__dirname, 'assets', 'icons');

function drawIcon(size) {
  const canvas = createCanvas(size, size);
  const ctx    = canvas.getContext('2d');
  const s      = size;
  const pad    = s * 0.1;
  const r      = (s - pad * 2) / 2;
  const cx     = s / 2;
  const cy     = s / 2;

  // Background circle — dark
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#1a1d23';
  ctx.fill();

  // Accent ring
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#6366f1';
  ctx.lineWidth   = s * 0.07;
  ctx.stroke();

  // Chart bars (simplified API diff icon)
  const barW = s * 0.08;
  const barGap = s * 0.04;
  const baseY = cy + r * 0.4;

  const bars = [
    { h: r * 0.5, color: '#22c55e' },  // added
    { h: r * 0.8, color: '#6366f1' },  // normal
    { h: r * 0.3, color: '#ef4444' },  // removed
  ];

  const totalW = bars.length * barW + (bars.length - 1) * barGap;
  let startX = cx - totalW / 2;

  bars.forEach((bar) => {
    ctx.beginPath();
    ctx.roundRect(startX, baseY - bar.h, barW, bar.h, [2, 2, 0, 0]);
    ctx.fillStyle = bar.color;
    ctx.fill();
    startX += barW + barGap;
  });

  return canvas.toBuffer('image/png');
}

try {
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of sizes) {
    const buf = drawIcon(size);
    fs.writeFileSync(path.join(outDir, `icon${size}.png`), buf);
    console.log(`icon${size}.png written`);
  }
} catch(e) {
  console.error('canvas not available, using fallback');
  // Fallback: write minimal 1x1 PNG
  const PNG_1x1 = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108020000009001' +
    '2e00000000c4944415478016360f8cfc000000002000165dd3a400000000049454e44ae426082', 'hex'
  );
  for (const size of sizes) {
    fs.writeFileSync(path.join(outDir, `icon${size}.png`), PNG_1x1);
    console.log(`icon${size}.png (placeholder) written`);
  }
}
