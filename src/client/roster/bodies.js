// Dunk Fest custom player bodies: Chad's archetype grid -> sprite body numbers.
//   height 1..3 (shortest to tallest), build 1..4 (thin, a bit bigger, muscular, chubby).
// Feed the result to PlayerSprites as look.build (needs the body patch in lib/dunk-sprites-players.js).
// Units are the sprite module's art pixels at scale 1 (the stock "wing" is about 95 px tall).

export const HEIGHTS = {
  1: { name: "Short", len: 0.88 },
  2: { name: "Medium", len: 1.0 },
  3: { name: "Tall", len: 1.12 },
};

// Widths/thickness per build. k = overall limb/hand/shoe thickness; tR/tR2 = waist/chest torso radius;
// shW/hipW = shoulder/hip half-width; armK/legK fine-tune arms and legs; delt = shoulder muscle; belly = gut;
// neckUp/headZ keep the face clear of wide shoulders.
export const BUILDS = {
  1: { name: "Thin",       k: 1.3,  shW: 8.6,  hipW: 4.4, tR: 6.0, tR2: 7.2, armK: 0.88, legK: 0.88, delt: 0,   belly: 0 },
  2: { name: "Bit bigger", k: 1.6,  shW: 10.2, hipW: 5.3, tR: 7.9, tR2: 9.0, armK: 1,    legK: 1,    delt: 0,   belly: 0 },
  3: { name: "Muscular",   k: 1.72, shW: 12.6, hipW: 5.2, tR: 7.8, tR2: 9.8, armK: 1.32, legK: 1.0, delt: 5.4, belly: 0, neckUp: 0.6, headZ: 5 },
  4: { name: "Chubby",     k: 1.85, shW: 10.6, hipW: 6.6, tR: 11.73, tR2: 10.35, armK: 1.15, legK: 1.18, delt: 0,  belly: 1.61, neckUp: 0.8, headZ: 6 },
};
const LIMBS = { thigh: 18.5, shin: 18.5, torso: 26, upper: 14, fore: 13 }; // stock "wing" lengths

/** Body numbers for a height (1-3) and build (1-4). `tweak` overrides any key for one player. */
export function bodyFor(height, build, tweak = {}) {
  const H = HEIGHTS[height] || HEIGHTS[2], B = BUILDS[build] || BUILDS[2];
  const out = { ...B };
  delete out.name;
  for (const key in LIMBS) out[key] = +(LIMBS[key] * H.len).toFixed(2);
  // taller players read a touch broader so they don't look stretched
  out.shW = +(out.shW * (0.96 + 0.04 * height)).toFixed(2);
  return { ...out, ...tweak };
}

export function archetypeName(height, build) {
  return `${(HEIGHTS[height] || HEIGHTS[2]).name} / ${(BUILDS[build] || BUILDS[2]).name}`;
}
