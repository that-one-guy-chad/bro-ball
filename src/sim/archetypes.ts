// Eight skill ratings on a 1-5 scale. The ratings are the whole player: the sim uses them for the
// rules and the CPU uses them to decide what to do (see ai.ts). An archetype is only a starting set of
// ratings (each start at 3 in everything) plus a look; DOG is Rocky's alone: 5 in every rating and unlimited turbo.
// Inside the sim a rating is stretched onto the old 10-point scale (see simRatings): 1-4 are 2-8, and a 5 is a bit better than 10.

export interface Ratings {
  spd: number; // speed
  pas: number; // passing
  stl: number; // stealing
  dnk: number; // dunking
  blk: number; // blocking
  thr: number; // 3PT: three-point and long jumper accuracy, and how often the CPU launches from range
  reb: number; // rebounding
  pow: number; // power
}

export type ArchetypeId = "power" | "sharpshooter" | "general" | "dog";

export interface Archetype {
  id: ArchetypeId;
  name: string;
  short: string;
  style: string;
  ratings: Ratings;
}

export const RATING_MAX = 5;
export const RATING_BUDGET = 24; // points a player can spend across all eight ratings (Rocky is exempt)

// Everyone starts with every rating at 3 (8 x 3 = 24 points, none left over); the editor moves points around.
const EVEN: Ratings = { spd: 3, pas: 3, stl: 3, dnk: 3, blk: 3, thr: 3, reb: 3, pow: 3 };

export const ARCHETYPES: Record<ArchetypeId, Archetype> = {
  power: {
    id: "power", name: "Power Big", short: "PWR", style: "inside",
    ratings: { ...EVEN },
  },
  sharpshooter: {
    id: "sharpshooter", name: "Sharpshooter", short: "SHP", style: "outside",
    ratings: { ...EVEN },
  },
  general: {
    id: "general", name: "Floor General", short: "GEN", style: "playmaker",
    ratings: { ...EVEN },
  },
  dog: {
    id: "dog", name: "DOG", short: "DOG", style: "pest",
    ratings: { spd: 5, pas: 5, stl: 5, dnk: 5, blk: 5, thr: 5, reb: 5, pow: 5 },
  },
};

// The three you can switch to in dev mode. DOG stays off this list.
export const ARCHETYPE_ORDER: ArchetypeId[] = ["power", "sharpshooter", "general"];

/** 1-5 -> the 10-point numbers the sim formulas were tuned on. A 5 gets a small extra boost on top. */
// Compressed: the 1 floor is lifted 40% (2 -> 2.8), the 4 and 5 tops are unchanged, 2 and 3 sit between.
const SIM_SCALE = [2.8, 2.8, 4.6, 6.3, 8, 11];
export const simRating = (v: number) => SIM_SCALE[Math.max(1, Math.min(RATING_MAX, Math.round(v)))];
export const simRatings = (r: Ratings): Ratings =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [k, simRating(v)])) as unknown as Ratings;

export const RATING_LABELS: [keyof Ratings, string][] = [
  ["spd", "SPD"], ["pas", "PAS"], ["stl", "STL"], ["thr", "3PT"],
  ["dnk", "DNK"], ["blk", "BLK"], ["reb", "REB"], ["pow", "POW"],
];

// What each rating does, in plain words (shown in the editor). The CPU reads the same numbers.
export const RATING_INFO: Record<keyof Ratings, string> = {
  spd: "How fast you run and how long your turbo lasts. Fast players win the race to the rim and get back on defense first.",
  pas: "How quickly and safely you throw the ball. Good passers are hard to steal from and look for the open teammate.",
  stl: "Your knack for taking the ball away and grabbing passes out of the air. High players go after the ball more often.",
  dnk: "How far out you can dunk, and how big. 1-2 finish with layups, 3 throws down medium dunks, and 4-5 go big from long range with turbo. Big dunkers attack the basket every chance they get.",
  blk: "How high you jump and how far you reach to swat shots. High players protect the rim and stop shots in the paint.",
  thr: "How accurate you are from long range. High players also take more threes and wait out on the arc.",
  reb: "How well you win the ball after a miss. High players get to it first and crash the boards.",
  pow: "Your strength. You shove harder, are tough to knock over, and your dunks are hard to block.",
};
export const FIVE_NOTE = "A 5 gives you a little extra edge.";
