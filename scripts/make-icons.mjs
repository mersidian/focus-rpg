/**
 * Renders the app icon to the PNG sizes a home-screen install needs.
 *
 *   node scripts/make-icons.mjs
 *
 * There is no artist on this project (SPEC §8), so the mark is still built
 * from the interface's own vocabulary: the session's progress rail, bent into a
 * ring three-quarters full on the app's indigo ground. The second version, at
 * the author's asking for something with more life in it, lights that ring —
 * a gradient that brightens toward its head, a spark where the time has got to,
 * and a watch bezel of sixty ticks around it — and puts a cut gem at the
 * centre where a dot was: focused minutes, banked as loot, which is the app in
 * one picture. One accent, the teal the ladder starts at.
 *
 * Every mark sits inside the maskable safe zone (a circle of radius 204 at the
 * centre of 512), so Android can crop it to any shape without losing a tick.
 */
import sharp from "sharp";
import { writeFileSync } from "node:fs";

// Ticks: 60 around a bezel, every fifth one longer, like a watch.
const ticks = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 60) * Math.PI * 2;
  const major = i % 5 === 0;
  const r1 = 196, r2 = major ? 178 : 186;
  const x1 = 256 + r1 * Math.sin(a), y1 = 256 - r1 * Math.cos(a);
  const x2 = 256 + r2 * Math.sin(a), y2 = 256 - r2 * Math.cos(a);
  return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${major ? "#4a5672" : "#2c3550"}" stroke-width="${major ? 5 : 3}" stroke-linecap="round"/>`;
}).join("");

const R = 150;

/** `rounded` draws the corners in; a platform that masks the icon itself wants it square. */
const icon = (rounded) => `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="ground" cx="50%" cy="42%" r="70%">
      <stop offset="0" stop-color="#1f2942"/>
      <stop offset="0.6" stop-color="#141a2b"/>
      <stop offset="1" stop-color="#0c1020"/>
    </radialGradient>
    <linearGradient id="arc" x1="256" y1="106" x2="106" y2="256" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#3e8f86"/>
      <stop offset="0.55" stop-color="#7fd6c6"/>
      <stop offset="1" stop-color="#d9fff6"/>
    </linearGradient>
    <linearGradient id="gemL" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#bff5ea"/><stop offset="1" stop-color="#5fb8aa"/>
    </linearGradient>
    <linearGradient id="gemR" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#7fd6c6"/><stop offset="1" stop-color="#2f6f69"/>
    </linearGradient>
    <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="12"/>
    </filter>
    <radialGradient id="spark">
      <stop offset="0" stop-color="#e8fffa" stop-opacity="0.9"/>
      <stop offset="0.35" stop-color="#9ff0e0" stop-opacity="0.45"/>
      <stop offset="1" stop-color="#7fd6c6" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="halo">
      <stop offset="0" stop-color="#7fd6c6" stop-opacity="0.32"/>
      <stop offset="1" stop-color="#7fd6c6" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="url(#ground)"/>
  ${ticks}

  <!-- the track, and the arc with its glow under it -->
  <circle cx="256" cy="256" r="${R}" fill="none" stroke="#232b42" stroke-width="22"/>
  <path d="M 256 106 A ${R} ${R} 0 1 1 106 256" fill="none" stroke="#7fd6c6" stroke-opacity="0.55"
        stroke-width="30" stroke-linecap="round" filter="url(#glow)"/>
  <path d="M 256 106 A ${R} ${R} 0 1 1 106 256" fill="none" stroke="url(#arc)"
        stroke-width="22" stroke-linecap="round"/>

  <!-- the spark at the head of the arc -->
  <circle cx="106" cy="256" r="40" fill="url(#spark)"/>
  <circle cx="106" cy="256" r="8" fill="#ffffff"/>

  <!-- the gem: a cut crystal, lit from the top left -->
  <circle cx="256" cy="262" r="110" fill="url(#halo)"/>
  <g transform="translate(256 256) scale(1.18)">
    <polygon points="0,-74 -52,-14 0,78" fill="url(#gemL)"/>
    <polygon points="0,-74 52,-14 0,78" fill="url(#gemR)"/>
    <polygon points="0,-74 -52,-14 0,-14" fill="#e8fffa"/>
    <polygon points="0,-74 52,-14 0,-14" fill="#a6ecdf"/>
    <polygon points="-52,-14 0,78 0,-14" fill="#6cc4b6" opacity="0.55"/>
    <polyline points="-52,-14 0,-74 52,-14 0,78 -52,-14 52,-14" fill="none" stroke="#e8fffa" stroke-opacity="0.5" stroke-width="2" stroke-linejoin="round"/>
  </g>
</svg>`;

for (const [name, size, rounded] of [
  ["icon-192.png", 192, true],
  ["icon-512.png", 512, true],
  ["icon-maskable-512.png", 512, false],
  // Square: iOS cuts its own corners, and transparent ones would come out black.
  ["apple-touch-icon.png", 180, false],
]) {
  const png = await sharp(Buffer.from(icon(rounded))).resize(size, size).png().toBuffer();
  writeFileSync(new URL(`../public/${name}`, import.meta.url), png);
  console.log(`  ${name.padEnd(24)} ${size}x${size}  ${(png.length / 1024).toFixed(1)} KB`);
}
