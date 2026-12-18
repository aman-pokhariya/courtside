# Part 19: Projects in 3D orbit

**At the end of this part** the Projects section has an **Orbit 3D** button. It shows a little Earth with the Moon circling it (your first CSS project, now in 3D) and each of your projects as a planet. Drag to look around, and click a planet to open its project.

---

## Things you do by hand

Nothing to set up. Click **Orbit 3D** in the Projects section. Then try a technology filter: only the matching planets stay in orbit.

---

## The files in this part

| File | What it does |
|---|---|
| `client/src/features/orbit/ProjectOrbit.jsx` | The whole 3D scene |
| `client/src/pages/public/sections/Projects.jsx` | The Grid / Orbit 3D switch, and loading the scene only when needed |
| `client/vite.config.js` | Puts three.js in its own file |

---

## How it works

### three.js and React Three Fiber

**three.js** is the most popular 3D library for the web. It draws with **WebGL**, which runs on your graphics card. A 3D scene is made of:

| Piece | Here |
|---|---|
| a **camera** | where you look from |
| **lights** | soft light everywhere, plus a "sun" from one side, so the Earth has a day and a night half |
| **meshes**, each a **geometry** (shape) plus a **material** (surface) | spheres for the Earth, the Moon and the planets |

**React Three Fiber** (R3F) lets you write a three.js scene as JSX. `<mesh>` creates a `THREE.Mesh`, `<sphereGeometry args={[1.6, 64, 64]} />` creates a sphere of radius 1.6. **drei** is a box of ready-made helpers: we use its `Stars` and `OrbitControls` (drag to rotate).

```jsx
<Canvas camera={{ position: [0, 6, 14], fov: 45 }}>
  <ambientLight intensity={0.35} />
  <directionalLight position={[8, 4, 6]} intensity={2.4} />
  <Earth />
  <Moon />
  {planets.map((planet) => <Planet key={planet.project._id} {...planet} />)}
  <OrbitControls enableZoom={false} autoRotate />
</Canvas>
```

### Making things move

`useFrame` runs a function on every frame, about 60 times a second, with `delta`: the seconds since the last frame. Each planet sits inside a **pivot** group at the centre. Rotating the pivot swings the planet around in a circle:

```js
useFrame((state, delta) => {
  if (spin && !hovered) pivot.current.rotation.y += delta * speed;
});
```

Multiplying by `delta` keeps the speed the same on a 60 Hz and a 144 Hz screen. Farther planets move more slowly, like real ones, and a planet pauses while you point at it, so it's easy to click.

### A painted Earth, no image files

The Earth's texture is painted at runtime on a 2D `<canvas>`: a blue sea, green and sandy blobs for continents, white poles and wisps of cloud. `THREE.CanvasTexture` then wraps that picture around the sphere. A seeded random generator makes the "random" continents the same on every visit. No download is needed.

### The planet names

The names are ordinary HTML laid over the 3D canvas. On every frame, each planet's 3D position is **projected** to a point on the flat screen, and its name moves there:

```js
mesh.getWorldPosition(point);
point.project(camera);                       // x and y now go from -1 to 1 across the screen
const x = (point.x * 0.5 + 0.5) * size.width;
label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
```

The styles are changed directly, skipping React, because re-rendering React 60 times a second would be slow.

### Keeping the page fast

- **Lazy loading.** three.js is about 950 KB. `lazy(() => import('ProjectOrbit.jsx'))` means it's only downloaded when someone clicks Orbit 3D. Visitors who never click it never download it.
- **Only while visible.** An IntersectionObserver switches the drawing loop off (`frameloop="never"`) when the 3D view is scrolled out of sight, which saves battery.
- **No zoom.** The mouse wheel keeps scrolling the page instead of zooming into space. On touch screens, dragging is off so swiping still scrolls the page, and a tap opens a planet.
- **Reduce motion.** Visitors with "reduce motion" on get a still scene.

### Accessibility

A 3D canvas is invisible to screen readers, so the same projects are also listed as normal links in a hidden list. And the grid view is the default; the 3D view is an extra.

---

## Check that it works

- [ ] Orbit 3D shows the Earth, the Moon and one planet per project, each with its name.
- [ ] Clicking a planet opens its project.
- [ ] In your browser's developer tools (F12 > Network), the `three-…js` file only downloads when you click Orbit 3D.

## If something goes wrong

| Problem | Fix |
|---|---|
| The 3D view stays blank | WebGL may be off. In Chrome or Edge, check Settings > System > "Use graphics acceleration when available". |
| The console shows `THREE.Clock: This module has been deprecated` | A notice from inside React Three Fiber, not from your code. It's harmless and will go away when R3F updates. |

## Questions you might be asked

**What is WebGL?** A browser API for drawing 3D graphics with the graphics card. three.js makes it much easier to use.

**What does React Three Fiber add to three.js?** It lets you describe the 3D scene with React components and props, instead of creating and updating three.js objects by hand.

**How do the planets orbit?** Each planet is placed inside a group at the centre, and `useFrame` rotates the group a little on every frame, multiplied by the time since the last frame.

**three.js is big. How does it not slow the site down?** It's lazy-loaded: it downloads only when someone opens the 3D view, and the scene stops drawing when it's off screen.
