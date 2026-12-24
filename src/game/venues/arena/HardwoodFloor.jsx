// A real varnished hardwood basketball floor (used by the arena and the gym).
//
// Colour: the Poly Haven wood photo is tiled into one big canvas (boards run
// lengthwise, like a real court), graded to the venue's wood tone, then the
// team paint is applied on top of the grain: keys, centre circle and logo,
// a stained 3-point area and the out-of-bounds apron with wordmarks.
// Detail: the wood's normal and roughness maps are tiled separately at full
// resolution, so the grain and board joints stay crisp up close.
// Gloss: on High/Ultra a planar reflection mirrors players and lights like a
// freshly varnished floor; lower levels use a clearcoat reflection.
// The regulation lines are the shared <CourtLines> overlay.
import { MeshReflectorMaterial } from '@react-three/drei';
import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../publicUrl.js';
import CourtLines from '../shared/CourtLines.jsx';
import { COURT_CANVAS } from '../shared/courtLines.js';

const TILE_M = 2; // the Poly Haven floors are 2 x 2 m

function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

// The 3-point region (arc + corner lines) of one end, in court-canvas pixels.
function threePointPath(ctx, end) {
  const { W, H, pad, hoopFromBaseline, cornerX, cornerStraight } = COURT_CANVAS;
  const cx = W / 2;
  const baseY = end === -1 ? pad : H - pad;
  const dir = end === -1 ? 1 : -1;
  const hoopY = baseY + dir * hoopFromBaseline;
  const arcRadius = Math.hypot(cx - cornerX, cornerStraight - hoopFromBaseline);
  const arcAngle = Math.acos((cx - cornerX) / arcRadius);
  ctx.beginPath();
  ctx.moveTo(cornerX, baseY);
  ctx.lineTo(cornerX, baseY + dir * cornerStraight);
  if (dir === 1) ctx.arc(cx, hoopY, arcRadius, Math.PI - arcAngle, arcAngle, true);
  else ctx.arc(cx, hoopY, arcRadius, Math.PI + arcAngle, -arcAngle, false);
  ctx.lineTo(W - cornerX, baseY);
  ctx.closePath();
}

function bakeFloor(image, size, opts, pxPerM) {
  const [floorW, floorL] = size;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(floorW * pxPerM);
  canvas.height = Math.round(floorL * pxPerM);
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(opts.seed ?? 11);

  // ---- wood: tiles rotated so the boards run along the court (canvas y) ----
  const tile = TILE_M * pxPerM;
  // Colour-grade the wood once, at the size of one tile, then stamp that copy.
  // Setting ctx.filter on the big canvas instead ran the filter over the whole
  // 1024 px photo for every stamp (600+ times) in a single GPU flush: on a weak
  // GPU that tripped the Windows GPU watchdog and lost the WebGL context.
  const tilePx = Math.ceil(tile + 1);
  const woodTile = document.createElement('canvas');
  woodTile.width = tilePx;
  woodTile.height = tilePx;
  const woodCtx = woodTile.getContext('2d');
  woodCtx.imageSmoothingQuality = 'high';
  woodCtx.filter = opts.woodFilter ?? 'none';
  woodCtx.drawImage(image, 0, 0, tilePx, tilePx);
  for (let y = -tile * rand(); y < canvas.height; y += tile) {
    for (let x = 0; x < canvas.width; x += tile) {
      ctx.save();
      ctx.translate(x + tile / 2, y + tile / 2);
      ctx.rotate(Math.PI / 2);
      ctx.scale(rand() < 0.5 ? -1 : 1, rand() < 0.5 ? -1 : 1);
      ctx.drawImage(woodTile, -tile / 2 - 0.5, -tile / 2 - 0.5, tile + 1, tile + 1);
      ctx.restore();
    }
  }
  // Large, soft tone drift (boards were never all the same colour) and wear.
  for (let i = 0; i < 60; i += 1) {
    const x = rand() * canvas.width;
    const y = rand() * canvas.height;
    const r = (2 + rand() * 5) * pxPerM;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rand() < 0.5;
    g.addColorStop(0, light ? `rgba(255,236,200,${0.05 + rand() * 0.05})` : `rgba(70,35,10,${0.04 + rand() * 0.05})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  if (opts.wear) {
    // Scuffs and dull traffic areas (gym floors): fine dark streaks.
    for (let i = 0; i < 900 * opts.wear; i += 1) {
      ctx.strokeStyle = `rgba(40,25,12,${0.04 + rand() * 0.08})`;
      ctx.lineWidth = 0.6 + rand() * 1.4;
      const x = rand() * canvas.width;
      const y = rand() * canvas.height;
      const a = rand() * Math.PI;
      const l = (0.1 + rand() * 0.5) * pxPerM;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (rand() - 0.5) * 6, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
  }

  // ---- paint, drawn in court-canvas coordinates so it lines up with the lines ----
  const courtX = (floorW - COURT_CANVAS.sizeM[0]) / 2 * pxPerM;
  const courtY = (floorL - COURT_CANVAS.sizeM[1]) / 2 * pxPerM;
  const sx = (COURT_CANVAS.sizeM[0] * pxPerM) / COURT_CANVAS.W;
  const sy = (COURT_CANVAS.sizeM[1] * pxPerM) / COURT_CANVAS.H;
  const { W, H, pad, keyW, keyH } = COURT_CANVAS;
  const cx = W / 2;
  const cy = H / 2;
  ctx.save();
  ctx.setTransform(sx, 0, 0, sy, courtX, courtY);

  // Apron: everything outside the boundary line (even-odd cut-out of the court).
  if (opts.apron) {
    ctx.save();
    ctx.globalAlpha = opts.apronAlpha ?? 0.93;
    ctx.fillStyle = opts.apron;
    ctx.beginPath();
    ctx.rect(-courtX / sx, -courtY / sy, canvas.width / sx, canvas.height / sy);
    ctx.rect(pad, pad, W - pad * 2, H - pad * 2);
    ctx.fill('evenodd');
    ctx.restore();
  }
  // Stained 3-point areas (darker wood inside the arc, as on many pro floors).
  if (opts.arcStain) {
    ctx.fillStyle = opts.arcStain;
    for (const end of opts.halfOnly ? [-1] : [-1, 1]) {
      threePointPath(ctx, end);
      ctx.fill();
    }
  }
  // Keys
  if (opts.key) {
    ctx.save();
    ctx.globalAlpha = opts.keyAlpha ?? 0.88;
    ctx.fillStyle = opts.key;
    ctx.fillRect(cx - keyW / 2, pad, keyW, keyH);
    if (!opts.halfOnly) ctx.fillRect(cx - keyW / 2, H - pad - keyH, keyW, keyH);
    ctx.restore();
  }
  // Centre circle + logo
  if (opts.center) {
    ctx.save();
    ctx.globalAlpha = opts.keyAlpha ?? 0.88;
    ctx.fillStyle = opts.center;
    ctx.beginPath();
    ctx.arc(cx, cy, 128, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (opts.logo) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 2); // reads from the broadcast side
    ctx.scale(1, sy / sx);
    if (opts.logoRing) {
      ctx.strokeStyle = opts.logoRing;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 112, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${opts.logoSize ?? 70}px Anton, Impact, "Arial Black", sans-serif`;
    if (opts.logoOutline) {
      ctx.lineWidth = 7;
      ctx.strokeStyle = opts.logoOutline;
      ctx.strokeText(opts.logo, 0, 4);
    }
    ctx.fillStyle = opts.logoColor ?? '#ffffff';
    ctx.fillText(opts.logo, 0, 4);
    if (opts.logoSub) {
      ctx.font = '700 22px Inter, Arial, sans-serif';
      ctx.fillStyle = opts.logoRing ?? '#ffffff';
      ctx.fillText(opts.logoSub, 0, 62);
    }
    ctx.restore();
  }
  // Wordmarks on the apron: along both sidelines and under each basket.
  const words = opts.wordmarks ?? [];
  if (words.length && opts.apron) {
    ctx.save();
    ctx.fillStyle = opts.wordColor ?? 'rgba(255,255,255,0.9)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const outside = (opts.apronWidthM ?? 2) / 2;
    for (const [i, side] of [-1, 1].entries()) {
      const text = words[i % words.length];
      ctx.save();
      // Sideline aprons: x = pad - outside metres (court px scale on x).
      ctx.translate(side < 0 ? pad - (outside * COURT_CANVAS.W) / COURT_CANVAS.sizeM[0] : W - pad + (outside * COURT_CANVAS.W) / COURT_CANVAS.sizeM[0], cy);
      ctx.rotate(side < 0 ? -Math.PI / 2 : Math.PI / 2);
      ctx.scale(1, sy / sx);
      ctx.font = '900 64px Anton, Impact, "Arial Black", sans-serif';
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
    if (opts.baselineWord) {
      for (const end of [-1, 1]) {
        ctx.save();
        ctx.translate(cx, end < 0 ? pad - 34 : H - pad + 34);
        if (end > 0) ctx.rotate(Math.PI);
        ctx.font = '900 40px Anton, Impact, "Arial Black", sans-serif';
        ctx.fillText(opts.baselineWord, 0, 0);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
}

function tiled(texture, size, colorSpace) {
  const t = texture.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.center.set(0, 0);
  t.rotation = Math.PI / 2; // boards along the court's length
  t.repeat.set(size[1] / TILE_M, size[0] / TILE_M);
  t.anisotropy = 16;
  t.colorSpace = colorSpace;
  t.needsUpdate = true;
  return t;
}

// size: [width (x), length (z)] in metres. The court is centred in it.
export default function HardwoodFloor({
  quality,
  base = publicUrl('venues/arena/'),
  size = [33, 53],
  paint = {},
  lines = { lines: '#f7f4ec' },
  gloss = 1,
  normalScale = 0.4,
  roughness = 0.42,
  clearcoatRoughness = 0.14,
}) {
  const [diffuse, normal, rough] = useLoader(THREE.TextureLoader, [`${base}wood_diff_1k.jpg`, `${base}wood_nor_gl_1k.jpg`, `${base}wood_rough_1k.jpg`]);
  const pxPerM = { low: 22, medium: 30, high: 40, ultra: 52 }[quality?.level] ?? 34;
  const paintKey = JSON.stringify(paint);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const map = useMemo(() => bakeFloor(diffuse.image, size, paint, pxPerM), [diffuse, paintKey, pxPerM, size[0], size[1]]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const normalMap = useMemo(() => tiled(normal, size, THREE.NoColorSpace), [normal, size[0], size[1]]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const roughnessMap = useMemo(() => tiled(rough, size, THREE.NoColorSpace), [rough, size[0], size[1]]);
  const nScale = useMemo(() => new THREE.Vector2(normalScale, normalScale), [normalScale]);
  useEffect(() => () => { map.dispose(); normalMap.dispose(); roughnessMap.dispose(); }, [map, normalMap, roughnessMap]);

  const reflect = Boolean(quality?.reflections) && gloss > 0;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={size} />
        {reflect ? (
          // No normalMap here: drei's reflector re-uses it to distort the mirror
          // image with its own (outdated) shader code, which blows the floor out.
          // The board-by-board gloss comes from the roughness map instead.
          <MeshReflectorMaterial
            map={map}
            roughnessMap={roughnessMap}
            roughness={roughness}
            metalness={0}
            resolution={quality.reflectorRes}
            blur={[260, 90]}
            mixBlur={0.75}
            mixStrength={1.25 * gloss}
            mixContrast={1.05}
            mirror={0.42}
            depthScale={0.6}
            minDepthThreshold={0.55}
            maxDepthThreshold={1.3}
            depthToBlurRatioBias={0.28}
            envMapIntensity={0.55}
          />
        ) : (
          <meshPhysicalMaterial
            map={map}
            normalMap={normalMap}
            normalScale={nScale}
            roughnessMap={roughnessMap}
            roughness={roughness}
            metalness={0}
            clearcoat={0.75 * gloss}
            clearcoatRoughness={clearcoatRoughness}
            envMapIntensity={0.8}
          />
        )}
      </mesh>
      <CourtLines style={lines} res={quality?.level === 'ultra' ? 2 : 1.5} roughness={0.3} envMapIntensity={0.6} />
    </group>
  );
}
