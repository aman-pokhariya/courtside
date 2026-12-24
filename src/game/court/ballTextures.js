// The picture for the scrolling LED boards around the arena.
import * as THREE from 'three';

const textureCache = new Map();

export function getLedBannerTexture() {
  const key = 'legends-led-banner';
  if (textureCache.has(key)) return textureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 128;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const bg = ctx.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#060d1c');
  bg.addColorStop(1, '#0b1630');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 2048, 128);
  ctx.fillStyle = '#ff7a1a';
  ctx.fillRect(0, 0, 2048, 7);
  ctx.fillRect(0, 121, 2048, 7);

  // Four panels of messages, so the scrolling ribbon always has something new.
  const panels = [
    ['COURTSIDE LEGENDS', '#ffffff', '#ffb703'],
    ['SHOOT FOR THE RECORD', '#ffb703', '#ffffff'],
    ['LEGENDS NEVER DIE', '#ffffff', '#38bdf8'],
    ['FROM DOWNTOWN', '#ff7a1a', '#ffffff'],
  ];
  panels.forEach(([label, color, dot], index) => {
    const x = 256 + index * 512;
    ctx.fillStyle = color;
    // Shrink long messages so each one fits its 512 px panel.
    let size = 58;
    ctx.font = `italic 900 ${size}px Arial`;
    while (ctx.measureText(label).width > 440 && size > 30) {
      size -= 2;
      ctx.font = `italic 900 ${size}px Arial`;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, 66);
    ctx.fillStyle = dot;
    ctx.beginPath(); ctx.arc(index * 512 + 6, 64, 7, 0, Math.PI * 2); ctx.fill();
  });
  // LED pixel grid
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < 128; y += 4) ctx.fillRect(0, y, 2048, 1);
  for (let x = 0; x < 2048; x += 4) ctx.fillRect(x, 0, 1, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  textureCache.set(key, texture);
  return texture;
}
