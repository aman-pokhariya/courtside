// The layered sunset in the hero (Part 11), drawn as one SVG and inspired by
// your original illustration: rock spires, an island with a pagoda, a boat and the sea.
//
// Every layer moves by a different amount as --p (scroll progress) goes from
// 0 to 1. Near things move more than far things, which is what makes a flat
// picture feel deep: the parallax effect. Colours come from index.css.
import { useEffect, useState } from 'react';

// A tiny random number generator with a fixed seed, so the stars are in the same places on every visit.
function seededRandom(seed) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

const random = seededRandom(42);
const STARS = Array.from({ length: 90 }, (_, index) => ({
  x: Math.round(random() * 1600),
  y: Math.round(random() * 470),
  r: 0.6 + random() * 1.4,
  twinkle: index % 5 === 0, // only some twinkle, to keep the page light on the computer
  delay: (random() * 4).toFixed(2),
}));

// The sun's reflection on the water: short lines that get wider closer to you.
const SHINE = Array.from({ length: 11 }, (_, index) => ({
  y: 588 + index * 17,
  width: 50 + index * 13,
  offset: Math.round(Math.sin(index * 1.7) * 14),
  delay: (index * 0.27).toFixed(2),
}));

// Scroll moves a layer down by `amount`. Part 22 adds the mouse: --mx and --my
// (from -1 to 1) shift it sideways too, and nearer layers (bigger amounts) shift more.
const move = (amount) => ({
  transform: `translate3d(calc(var(--mx, 0) * ${amount * 0.25}px), calc(var(--p, 0) * ${amount}px + var(--my, 0) * ${amount * 0.08}px), 0)`,
});

// Phones are tall and narrow, so they see a narrower slice centred on the sun and the boat.
function useViewBox() {
  const pick = () => (window.innerWidth / window.innerHeight < 0.9 ? '370 0 980 900' : '0 0 1600 900');
  const [viewBox, setViewBox] = useState(pick);
  useEffect(() => {
    const onResize = () => setViewBox(pick());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return viewBox;
}

export default function SunsetScene() {
  const viewBox = useViewBox();

  return (
    <svg className="sunset-scene absolute inset-0 size-full" viewBox={viewBox} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="scene-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: 'var(--sky-top)' }} />
          <stop offset="42%" style={{ stopColor: 'var(--sky-mid)' }} />
          <stop offset="66%" style={{ stopColor: 'var(--sky-low)' }} />
        </linearGradient>
        <linearGradient id="scene-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: 'var(--sea-top)' }} />
          <stop offset="100%" style={{ stopColor: 'var(--sea-low)' }} />
        </linearGradient>
        <radialGradient id="scene-glow">
          <stop offset="0%" style={{ stopColor: 'var(--glow)' }} />
          <stop offset="100%" style={{ stopColor: 'var(--glow)', stopOpacity: 0 }} />
        </radialGradient>
        <radialGradient id="scene-moon-glow">
          <stop offset="0%" stopColor="#fff6dc" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#fff6dc" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* the sky */}
      <rect width="1600" height="900" fill="url(#scene-sky)" />

      {/* stars and the moon appear as night falls (night theme only) */}
      <g style={{ opacity: 'calc(var(--stars-on) * clamp(0, (var(--p, 0) - 0.35) * 2.2, 1))' }}>
        {STARS.map((star, index) => (
          <circle
            key={index}
            cx={star.x}
            cy={star.y}
            r={star.r}
            fill="#fff8e7"
            style={star.twinkle ? { animation: `twinkle 3s ease-in-out ${star.delay}s infinite` } : undefined}
          />
        ))}
      </g>
      <g
        style={{
          opacity: 'calc(var(--stars-on) * clamp(0, (var(--p, 0) - 0.45) * 2.5, 1))',
          transform: 'translateY(calc((1 - var(--p, 0)) * 90px))',
        }}
      >
        <circle cx="1470" cy="150" r="90" fill="url(#scene-moon-glow)" />
        <circle cx="1470" cy="150" r="30" fill="#f6f1df" />
        <circle cx="1461" cy="142" r="6" fill="#e2dbc4" />
        <circle cx="1480" cy="160" r="4" fill="#e2dbc4" />
      </g>

      {/* the sun, sinking as you scroll */}
      <g style={{ transform: 'translate(calc(var(--mx, 0) * 6px), calc(var(--p, 0) * var(--sun-drop)))' }}>
        <circle cx="900" cy="455" r="290" fill="url(#scene-glow)" />
        <circle cx="900" cy="455" r="118" style={{ fill: 'var(--sun)' }} />
      </g>

      {/* clouds drift sideways on their own and rise a little as you scroll */}
      <g style={{ ...move(-45), fill: 'var(--cloud)' }} opacity="0.9">
        <g style={{ animation: 'drift 38s ease-in-out infinite alternate' }}>
          <ellipse cx="300" cy="215" rx="125" ry="30" />
          <ellipse cx="370" cy="196" rx="85" ry="38" />
          <ellipse cx="450" cy="220" rx="110" ry="26" />
          <ellipse cx="225" cy="228" rx="70" ry="18" />
        </g>
        <g style={{ animation: 'drift 46s ease-in-out -12s infinite alternate-reverse' }}>
          <ellipse cx="1110" cy="190" rx="140" ry="30" />
          <ellipse cx="1195" cy="168" rx="95" ry="40" />
          <ellipse cx="1290" cy="195" rx="120" ry="26" />
        </g>
        <g style={{ animation: 'drift 30s ease-in-out -6s infinite alternate' }} opacity="0.85">
          <ellipse cx="860" cy="408" rx="190" ry="14" />
          <ellipse cx="960" cy="398" rx="120" ry="18" />
          <ellipse cx="720" cy="420" rx="110" ry="10" />
        </g>
        <g style={{ animation: 'drift 52s ease-in-out -20s infinite alternate-reverse' }} opacity="0.8">
          <ellipse cx="1460" cy="330" rx="95" ry="16" />
          <ellipse cx="1515" cy="318" rx="60" ry="20" />
        </g>
      </g>

      {/* birds, gone by nightfall */}
      <g
        style={{ opacity: 'calc(1 - var(--p, 0) * 1.6)', stroke: 'var(--near)', animation: 'drift 24s linear infinite alternate' }}
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
      >
        <path d="M1010,262 q7,-7 14,0 q7,-7 14,0" />
        <path d="M1048,284 q5,-5 10,0 q5,-5 10,0" />
        <path d="M980,292 q6,-6 12,0 q6,-6 12,0" />
      </g>

      {/* the sea, in front of the sun so the sun sets into it */}
      <rect y="575" width="1600" height="325" fill="url(#scene-sea)" />
      <g style={{ opacity: 'calc(1 - var(--p, 0) * var(--shine-fade))', fill: 'var(--shine)' }}>
        {SHINE.map((line) => (
          <rect
            key={line.y}
            x={900 - line.width / 2 + line.offset}
            y={line.y}
            width={line.width}
            height="3"
            rx="1.5"
            style={{ animation: `shimmer 2.6s ease-in-out ${line.delay}s infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
          />
        ))}
      </g>
      <g style={{ stroke: 'var(--shine)' }} opacity="0.14" strokeWidth="2" strokeLinecap="round">
        <path d="M120,640 h140 M330,700 h90 M980,630 h120 M1180,690 h160 M760,760 h110 M1400,780 h120 M200,820 h130" />
      </g>

      {/* far, hazy mountains on the horizon */}
      <path style={{ ...move(10), fill: 'var(--haze)' }} d="M380,578 L470,522 L520,540 L600,494 L680,538 L760,516 L840,560 L900,578 Z" />
      <path style={{ ...move(14), fill: 'var(--haze)' }} d="M432,578 L446,468 C450,450 466,448 470,466 L486,578 Z" />

      {/* the rock spires on the left */}
      <path
        style={{ ...move(25), fill: 'var(--far)' }}
        d="M0,580 L0,500 C20,488 40,490 52,470 L70,430 C80,420 92,428 98,445 L112,500 C124,515 140,512 150,495 L162,420 L175,330 C180,305 196,300 202,322 L214,400 L226,500 C236,520 262,522 280,505 L300,470 L318,402 C324,384 338,384 344,402 L360,480 C372,520 400,540 430,550 L520,580 Z"
      />

      {/* the island with the pagoda and its trees */}
      <g style={{ ...move(45), fill: 'var(--mid)', stroke: 'var(--mid)' }}>
        <path
          strokeWidth="0"
          d="M960,600 C990,568 1010,556 1040,550 L1080,522 C1100,502 1110,472 1130,456 L1150,420 C1160,401 1175,392 1190,392 L1290,392 C1310,394 1322,408 1330,425 L1350,470 C1362,490 1380,498 1400,506 L1450,522 C1490,534 1520,542 1560,554 L1600,562 L1600,600 Z"
        />
        <g strokeWidth="0">
          <rect x="1196" y="380" width="88" height="14" />
          <rect x="1206" y="350" width="68" height="32" />
          <path d="M1176,357 Q1204,351 1214,337 L1266,337 Q1276,351 1304,357 L1286,361 L1194,361 Z" />
          <rect x="1214" y="318" width="52" height="22" />
          <path d="M1186,325 Q1211,319 1220,305 L1260,305 Q1269,319 1294,325 L1278,329 L1202,329 Z" />
          <rect x="1222" y="290" width="36" height="18" />
          <path d="M1198,297 Q1219,291 1226,277 L1254,277 Q1261,291 1282,297 L1268,301 L1212,301 Z" />
          <rect x="1238" y="244" width="4" height="36" />
          <circle cx="1240" cy="262" r="4.5" />
          <circle cx="1240" cy="251" r="3.5" />
        </g>
        <g fill="none" strokeWidth="4" strokeLinecap="round">
          <path d="M1150,436 C1146,416 1138,402 1124,394" />
          <path d="M1336,446 C1341,428 1350,414 1362,406" />
          <path d="M1422,508 L1426,478" />
        </g>
        <g strokeWidth="0">
          <ellipse cx="1116" cy="390" rx="32" ry="9" />
          <ellipse cx="1136" cy="381" rx="22" ry="7" />
          <ellipse cx="1372" cy="402" rx="34" ry="9" />
          <ellipse cx="1352" cy="394" rx="20" ry="7" />
          <ellipse cx="1428" cy="474" rx="22" ry="7" />
        </g>
      </g>

      {/* the boat, bobbing on the water */}
      <g style={{ ...move(55), fill: 'var(--mid)' }}>
        <g style={{ animation: 'bob 4s ease-in-out infinite', transformBox: 'fill-box', transformOrigin: 'center bottom' }}>
          <path d="M800,586 L880,586 C874,598 860,602 840,602 C818,602 806,596 800,586 Z" />
          <rect x="836" y="520" width="3" height="66" />
          <path d="M840,524 C860,530 868,548 866,578 L842,578 Z" />
          <path d="M832,536 C818,546 812,562 814,578 L834,578 Z" />
        </g>
      </g>

      {/* dark rocks right in front of you: they move the most */}
      <g style={{ ...move(150), fill: 'var(--near)', stroke: 'var(--near)' }}>
        <path strokeWidth="0" d="M0,900 L0,760 C20,748 46,742 70,750 L120,722 C146,712 170,720 186,738 L230,790 C252,812 270,840 284,900 Z" />
        <path strokeWidth="0" d="M1600,900 L1600,700 C1584,690 1562,692 1546,704 L1496,742 C1474,756 1460,770 1446,790 L1404,846 C1392,866 1384,884 1380,900 Z" />
        <path fill="none" strokeWidth="6" strokeLinecap="round" d="M1562,704 C1558,672 1542,652 1524,642 C1508,634 1496,622 1490,608" />
        <g strokeWidth="0">
          <ellipse cx="1482" cy="602" rx="34" ry="10" />
          <ellipse cx="1514" cy="618" rx="24" ry="8" />
          <ellipse cx="1462" cy="614" rx="18" ry="6" />
        </g>
      </g>
    </svg>
  );
}
