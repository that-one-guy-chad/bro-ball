// Every number that shapes how the game feels lives here, so balance changes need no logic edits.
// Units: feet and seconds. x runs baseline to baseline, z runs sideline to sideline, y is height.

export const COURT = {
  length: 94,
  width: 50,
  rimY: 10,
  hoopZ: 25,
  hoopInset: 5.25, // rim center distance from the baseline
  threeR: 23.75,
  cornerThreeZ: 22, // corner three runs straight where |z - hoopZ| > this
  cornerThreeX: 14,
  fourR: 32, // the 4-point arc: a circle around the hoop that runs out to both sidelines (no corner)
};

export const TUNING = {
  tickRate: 60,
  gravity: 34,

  // movement. Run speed = baseSpeed + spd * speedPerPoint.
  // SPD 3 / 6 / 9 run at 16.1 / 17.1 / 18.2 ft/s (was 13.8 / 16.0 / 18.3).
  baseSpeed: 17.25, // ft/s at speed rating 0
  speedPerPoint: 0.4025, // +15%
  turboMult: 1.4,
  accel: 70,
  turboMax: 100,
  // Drain per second = turboDrain - spd * turboDrainPerPoint.
  // SPD 3 / 6 / 9 empty a full bar in 2.4 / 3.0 / 4.2 s.
  turboDrain: 51, // per second at speed rating 0
  turboDrainPerPoint: 3,
  turboRegen: 16,

  // jumping
  shotJumpVy: 15,
  blockJumpVy: 15.5, // plain jump (no ball); dev sliders adjust this and the turbo bonus
  jumpTurboVy: 2.5, // added to a plain jump while turbo is held
  blockJumpPerPoint: 0.45,

  // shot meter: fills while shoot is held; releasing in the green zone at the top boosts the shot
  meterTime: 0.45, // seconds to fill the meter; the top lines up with the top of the jump
  meterAutoRelease: 1.15, // held too long: the shot goes up late on its own
  greenBase: 0.0539, // green zone size as a share of the meter
  greenPerThr: 0.01056, // per 3PT rating point
  greenCloseBonus: 0.10, // extra for close shots, fading out by 24 ft
  greenFireBonus: 0.05,
  greenMult: 1.2, // chance multiplier for a green release
  missSlope: 2.2, // how fast the chance drops the further outside green you release
  minTiming: 0.55,


  // dunks
  // Range = dunkBaseRange + (sim dnk - 2) * dunkRangePerPoint ft, so a DNK 1 starts at 9 ft; turbo multiplies it.
  // Tiers: 1 layup (DNK 1-2), 2 medium (DNK 3, or DNK 4-5 within dunkMediumRange of the rim or without turbo), 3 big (DNK 4-5, turbo, beyond dunkMediumRange), 4 special.
  dunkMediumRange: 12, // ft
  dunkBaseRange: 9,
  dunkRangePerPoint: 0.5,
  dunkRangeMult: 1.15, // all dunk ranges, every rating, with or without turbo
  dunkTurboMult: 1.3,
  dunkTierLift: [0, 1.6, 2.6, 3.5], // arc height by tier (index 1-3)
  dunkTierEndY: [0, 6.2, 5.4, 4.8], // how far below the rim the player is at the slam, by tier
  dunkTierTime: [0, 0.8, 0.9, 1], // flight time scale by tier
  dunkTime: 0.75,
  specGain: { dunk: 0.25, three: 0.25, steal: 0.25, block: 0.25, shove: 0.25 }, // special meter fill per action (1 = full)
  specialPoints: 2, // points for the scripted specials (Mario, Backboard)
  specialHang: 0.5, // Shatter Special: seconds swinging on the rim before the drop (matches HANG_SWING_SECONDS)

  // shooting
  layupDist: 6,
  layupBase: 0.7,
  midBaseNear: 0.64,
  midBaseFar: 0.5,
  fourMin: 0.15, fourMax: 0.25, // 4-pointer make chance runs from fourMin to fourMax as the same shot's 3-point chance goes from fourLo to fourHi
  fourLo: 0.2, fourHi: 0.6, fourFireMult: 1.5,
  fourFadeStart: 47, fourFadeLen: 20, // past half court a four's chance fades out to the floor over this many feet
  threeBase: 0.56,
  threeRatingMax: 9.4, // a 3PT 5 is 11 in the sim, but its three-point accuracy is capped here so 5s are not automatic
  deepPenaltyDist: 30,
  contestRadius: 5,
  contestGround: 0.85, // defender on the floor: multiplier at point-blank, easing to 1 at contestRadius
  contestAir: 0.7, // defender in the air contesting: multiplier at point-blank, easing to 0.85 at contestRadius
  fireBonus: 0.3,
  minChance: 0.03,
  maxChance: 0.96,
  bsMaxChance: 0.985, // make chance ceiling when BS level is on, so a trailing team's boost still counts on good shots

  // passing and defense
  passSpeed: 48,
  stealRange: 3.6,
  stealBase: 0.12,
  stealPerPoint: 0.035,
  stealCooldown: 0.55,
  shoveRange: 3.4,
  shoveHumanMult: 1.65, // human players' shove range multiplier (CPU players stay at 1x)
  shoveCooldown: 1.0,
  shoveCloseBonus: 0.2, // extra shove success chance when the victim is right next to the shover, fading to 0 at shoveRange
  shoveFrontBonus: 0.2, // extra shove success chance for a victim dead ahead, fading to 0 at the sides of the 180-degree arc
  knockdownTime: 0.8,
  blockReach: 1.7, // hand bubble radius in ft at BLK 0 (was 2.4: about 28% of jumpers got blocked)
  blockWindow: 0.35, // share of a jumper's flight, from release, that can still be blocked
  sloppyArc: 0.3, // a shot released in the bottom 30% of the jump arc counts as poorly timed
  sloppyReachBonus: 0.6, // poorly timed (late or low) shots: block hand bubble up to 60% bigger
  sloppyWindowBonus: 0.5, // ...and the blockable part of the flight up to 50% longer
  lateBlockFrom: 0.8, // 3-pointers only: a second, rare block window as the ball drops toward the rim
  lateBlockTo: 0.97,
  lateBlockReach: 3.2, // hand bubble radius in ft around the ball in the late window (BLK adds blockReachPerPoint)
  lateBlockChance: 0.12, // one roll per shot per defender who is in reach; BLK adds lateBlockPerPoint
  lateBlockPerPoint: 0.02,
  dunkBlockRadius: 3.2, // ft: an airborne defender this close to a dunker can contest the dunk
  blockReachPerPoint: 0.06, // was 0.12: with BLK 10 Power Bigs about 22% of jumpers got blocked
  blockKeep: 1.0, // after a block the blocker holds the ball and it cannot be stolen for this long
  inboundProtect: 1.5,
  pickupRadius: 2.2,

  // inbound reset after every made basket
  inboundSetupMin: 0, // the ball goes to the inbounder as soon as they reach the sideline spot
  inboundSetupMax: 6, // snap anyone still not in place after this
  inboundSetupWait: 0.5, // seconds after everyone is in place before the ball goes in
  defenderArcOut: 1, // defenders stand this far inside the top of the 3-point arc
  inboundAutoPass: 0.5, // the inbound goes in on its own this many seconds after the inbounder gets the ball
  inboundZoom: 0.15, // seconds the ball takes to fly to the inbounder
  inbounderDepth: 0.7, // feet in from the baseline, under the basket
  inbounderSide: 3, // feet beside the rim
  defenderSplitZ: 10, // defenders stand this far above and below the middle of the court

  // fire
  fireMakes: 3,
  fireShotsLimit: 5,

  // clock
  shotClock: 24,
  scorePause: 1.0,
  quarterBreak: 2.5,

  // jump ball to open the game
  // A dunk's make chance = dunkBase[tier] * contest, then eased by the dunker's DNK + POW. Specials always go down.
  dunkBase: [0, 0.76, 0.68, 0.54], // open-floor chance by tier (1 layup, 2 medium, 3 big)
  dunkContestRadius: 6, // ft: closest opponent inside this hurts the finish
  dunkContestGround: 0.38, // multiplier from a defender on the floor at point-blank, easing to 1 at the radius
  dunkContestAir: 0.5, // same for a defender in the air
  dunkContestRelief: 0.015, // share of the lost chance given back per point of (DNK + POW) above 8, up to dunkReliefMax
  dunkReliefMax: 0.5,
  specialSlow: 1.2, // special dunks play this much slower at their slowest, eased in and out (client time scale)
  dunkSlow: 1.08, // regular dunks and layups take this much longer, so defenders can get back and contest
  dunkLiftMult: 1.15, // and arc a little higher with the extra time
  dunkMissVx: [15, 19], // a missed dunk pops off the rim this fast away from the basket (ft/s)...
  dunkMissVy: [22, 26], // ...and this high, landing past the 3-point line
  dunkNoAirFloor: 0.8, // make chance never drops below this unless a defender is in the air contesting it
  dunkAirFloor: 0.6, // floor with a defender in the air, at the lowest DNK (sim 2)...
  dunkAirFloorPerDnk: 0.015, // ...plus this per sim DNK point (DNK 3 = 66%, DNK 5 = 73%)
  cpuPassLook: 0.2, // seconds a CPU holds the ball before it will consider passing
  cpuPassBar: 1.1, // CPU passes when a teammate's expected points beat its own times this (plus a little)
  cpuKickOut: 0.6, // CPU with a dunk on: how often it checks for a teammate on the arc with a better look
  cpuKickOutBar: 0.9, // ...and passes if the teammate's expected points beat this share of the dunk's
  rebEdge: 0.2, // a rebounder reaches this much further and higher per REB point above 6 (sim scale)
  dunkBlockBase: 0.22, // chance a defender in the air blocks a dunk, before BLK adds and DNK/POW take away
  dunkMissBoost: [1, 1.5, 2, 2.5], // make-chance multiplier after 0, 1, 2, 3+ straight misses at the rim (layups count); a make resets it. Capped at maxChance.
  dunkBlockFall: 0.9, // a blocked dunker is knocked down this long, like a shove...
  dunkBlockStun: 1.0, // ...then moves at 40% speed and cannot act for this much longer
  tipStart: 1.0, // seconds before the 3
  tipBeat: 0.9, // seconds between 3, 2, 1, GO
  tipBallY: 5, // the ball leaves the ref's hand at this height
  tipPeakY: 18, // and rises to this height before it starts to drop
  tipJumpVy: 20, // jumpers rise 5.9 ft, so their hands (9 ft up) get to about 15
  tipJumpers: 2.5, // feet each jumper stands from center
  tipMateDepth: 5, // teammates wait this many feet behind their jumper
  tipLoserLag: 0.12, // the loser jumps this long after the winner if they haven't pressed
  tipTimeout: 0.55, // nobody jumped this long after the peak: the ball is given to the tip team
  overtimeSeconds: 60,
};

export const CPU_LEVELS = {
  rookie: { think: 0.32, aimError: 0.14, bestChoice: 0.55, stealRate: 0.25, blockReact: 0.3, setFeet: 0.4 },
  pro: { think: 0.18, aimError: 0.08, bestChoice: 0.75, stealRate: 0.45, blockReact: 0.6, setFeet: 0.75 },
  legend: { think: 0.09, aimError: 0.03, bestChoice: 0.92, stealRate: 0.65, blockReact: 0.85, setFeet: 0.95 },
} as const;
export type CpuLevel = keyof typeof CPU_LEVELS;

export function attackHoopX(team: number): number {
  return team === 0 ? COURT.length - COURT.hoopInset : COURT.hoopInset;
}
export function defendHoopX(team: number): number {
  return attackHoopX(1 - team);
}

/** Dev tool: scale one family of hitbox ranges in place (1 = the shipped values). */
export type HitboxKind = "shove" | "dunks" | "block";
const HITBOX_KEYS: Record<HitboxKind, (keyof typeof TUNING)[]> = {
  shove: [],
  dunks: ["dunkBaseRange", "dunkRangePerPoint"],
  block: ["blockReach", "lateBlockReach", "blockReachPerPoint", "dunkBlockRadius"],
};
const HITBOX_BASE: Partial<Record<keyof typeof TUNING, number>> = {};
/** What each slider starts at: the shove slider is the human range multiplier (CPU players stay at 1x). */
export const HITBOX_DEFAULT: Record<HitboxKind, number> = { shove: TUNING.shoveHumanMult, dunks: 1, block: 1 };
export function scaleHitbox(kind: HitboxKind, m: number) {
  if (kind === "shove") { TUNING.shoveHumanMult = m; return; }
  for (const k of HITBOX_KEYS[kind]) {
    HITBOX_BASE[k] ??= TUNING[k] as number;
    (TUNING as unknown as Record<string, number>)[k] = HITBOX_BASE[k]! * m;
  }
}

/** BS level: rubber-banding. Every play roll (shots, dunks, steals, blocks) is scaled by the score gap, all game long.
 *  The trailing team's rolls go up to 1+boost, the leader's go down to 1-dampen, both reaching full strength at fullAt points. */
export const BS_TUNING = {
  none: { deadzone: 0, fullAt: 1, boost: 0, dampen: 0 },
  little: { deadzone: 2, fullAt: 12, boost: 0.5, dampen: 0.1 },
  lot: { deadzone: 0, fullAt: 5, boost: 1.0, dampen: 0.15 },
};
