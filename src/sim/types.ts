import type { ArchetypeId, Ratings } from "./archetypes";
import type { CpuLevel } from "./tuning";
import type { SeqGeom, SeqPlan, SpecialMove, ScriptedMove } from "./specials";
export type { SpecialMove, ScriptedMove };

/** The only thing a person, a controller or a CPU ever hands the game. */
export interface Input {
  mx: number; // -1..1 along the court
  mz: number; // -1..1 toward the near sideline
  turbo: boolean;
  pass: boolean; // pass / steal (shove with turbo)
  shoot: boolean; // shoot / jump / block
  special?: boolean; // secret Shatter Special dunk (Left Shift); never pressed by the CPU
}

export const NO_INPUT: Input = { mx: 0, mz: 0, turbo: false, pass: false, shoot: false };

/** Every factor that went into one shot's chance, in the order they are applied. */
export interface ShotBreakdown {
  zone: "layup" | "mid" | "three" | "four";
  dist: number;
  base: number; // by distance zone
  rating: number; // multiplier from the matching rating (DNK for layups, 3PT otherwise)
  deep: number; // multiplier past 30 ft
  contest: number; // multiplier from the closest defender
  timing: number; // multiplier from the shot meter
  green: boolean;
  fire: number; // added
  chance: number; // final, clamped
}

export interface PlayerSetup {
  name: string;
  team: 0 | 1;
  archetype: ArchetypeId;
  human: boolean;
  look: number; // seed for skin, hair and build
  custom?: string; // id of a custom player (players/<id>), drawn with their own body and head
  ratings?: Partial<Ratings>; // overrides the archetype's ratings
}

export interface PlayerStats {
  pts: number; fgm: number; fga: number; tpm: number; tpa: number;
  dunks: number; dka: number; reb: number; stl: number; blk: number; ast: number;
}

export type Action = "idle" | "run" | "jump" | "shoot" | "dunk" | "down" | "swipe" | "shove";

export interface Player {
  id: number;
  team: 0 | 1;
  name: string;
  archetype: ArchetypeId;
  r: Ratings;
  human: boolean;
  look: number;
  custom?: string;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  facing: 1 | -1;
  aim: number; // the direction they face in the court plane (radians, atan2(z, x)); the shove half circle is centered on it
  turbo: number;
  airborne: boolean;
  hasShotInAir: boolean; // jumped holding the ball, shot not yet released
  jumpT: number;
  jumpX: number; jumpZ: number; // where the jump shot left the floor (decides 2 vs 3)
  meter: number; // shot meter fill, 0..1 is the arc, above 1 is late
  lastShot: null | { fill: number; lo: number; green: boolean; t: number };
  lastBreak: ShotBreakdown | null; // full shot math of the last jumper, for the dev readout
  knockdown: number;
  stun: number;
  stealCd: number;
  shoveRooted: boolean; // a missed shove plants the shover for the swipe; a hit does not
  noStealT: number; // after a block the blocker keeps the ball: it cannot be stolen for this long
  shoveCd: number;
  swipeT: number;
  swipeKind: "steal" | "shove"; // what the last swipe was, for the animation
  pickupCd: number;
  dunk: null | { sx: number; sz: number; sy: number; ex: number; ez: number; t: number; T: number; contested: boolean; special: boolean; pts?: number; tier: 1 | 2 | 3 | 4 };
  specMeter: number; // special meter 0..1; dunks, threes, steals, blocks and shoves fill it
  hangT: number; // seconds left hanging on the rim after a Shatter Special
  rimMisses: number; // consecutive missed dunks/layups; lifts the next one's chance until one goes down
  streak: number; // consecutive makes
  onFire: boolean;
  fireShots: number;
  assistFrom: number;
  assistT: number;
  requestPass: boolean;
  requestShot: boolean;
  holdT: number; // time holding the ball
  prev: Input;
  input: Input;
  animT: number;
  action: Action;
  stats: PlayerStats;
}

export type FlightKind = "shot" | "pass";

export interface Flight {
  kind: FlightKind;
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  t: number;
  dur: number;
  arc: number;
  by: number;
  target: number; // receiver for passes
  made: boolean;
  points: number;
  blockable: boolean;
  sloppy?: number; // 0-1: how poorly timed the release was (late or low), widens block reach
  lateRolled?: number[]; // opponents already rolled for a late 3-point block
  checked: number[]; // opponents already rolled for an interception
  beforeBuzzer: boolean;
}

export interface Ball {
  state: "held" | "flight" | "loose" | "net";
  holder: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  flight: Flight | null;
  lastTeam: 0 | 1;
  lastShooter: number;
  reboundable: boolean;
  netT: number;
}

export type GameEvent =
  | { type: "score"; team: 0 | 1; pts: number; kind: "dunk" | "three" | "four" | "two" | "layup"; player: number; buzzer: boolean; special?: boolean }
  | { type: "miss"; player: number }
  | { type: "rim" }
  | { type: "bounce"; v: number }
  | { type: "dribble"; speed: number }
  | { type: "block"; player: number; victim: number; on: "dunk" | "shot"; late?: boolean }
  | { type: "steal"; player: number; victim: number }
  | { type: "shove"; player: number; victim: number }
  | { type: "pass"; player: number }
  | { type: "shot"; player: number; three: boolean; green: boolean; fill: number }
  | { type: "dunkStart"; player: number }
  | { type: "special"; player: number; opp: number; kind: SpecialMove }
  | { type: "specialBeat"; kind: ScriptedMove; name: string; player: number; opp: number }
  | { type: "specReady"; player: number }
  | { type: "onFire"; player: number }
  | { type: "fireOut"; player: number }
  | { type: "heatingUp"; player: number }
  | { type: "shotClock"; team: 0 | 1 }
  | { type: "buzzer"; quarter: number }
  | { type: "quarterStart"; quarter: number }
  | { type: "tipCount"; n: number }
  | { type: "tip"; player: number }
  | { type: "gameOver"; winner: 0 | 1 };

// setup: after a made basket everyone is walked to inbound spots; inbound: waiting for the inbound pass
export type Phase = "tipoff" | "play" | "scored" | "setup" | "inbound" | "buzzer" | "break" | "over";

export interface Settings {
  quarterSeconds: number;
  dev?: boolean; // practice mode: no game clock, no shot clock, ball comes back to you after a score
  quarters: number;
  cpuLevel: CpuLevel;
  bs?: "none" | "little" | "lot"; // BS level from the settings screen: rubber-banding on play rolls by score gap (see bsFactor)
  fours?: boolean; // 4-point shots beyond the 32 ft arc (default on)
  specials?: boolean; // special meter and special dunks; off disables the feature (default on)
  seed: number;
}

export interface GameState {
  tick: number;
  time: number;
  quarter: number; // 1-based, 5+ is overtime
  clock: number;
  shotClock: number;
  score: [number, number];
  phase: Phase;
  phaseT: number;
  possession: 0 | 1;
  inboundProtect: number;
  frozenTeam: number; // team that cannot move until an inbound pass is caught (-1 = none)
  setupReadyT: number; // seconds everyone has been in place during an inbound setup
  nextTipTeam: 0 | 1;
  /** Opening jump ball (quarter 1 with two players a side): the countdown, then the toss and the jump. */
  tip: null | { stage: "count" | "up"; called: number; winner: number; jumpAt: number[]; prevShoot: boolean[]; peakT: number };
  clockRunning: boolean;
  inbounder: number;
  spots: { x: number; z: number }[]; // where each player is walked to during setup
  players: Player[];
  ball: Ball;
  events: GameEvent[];
  seq: null | { pts: number; kind: ScriptedMove; actor: number; opp: number; t: number; geom: SeqGeom; plan: SeqPlan; beat: number }; // a special dunk in progress: everyone else is frozen
  rng: number;
  settings: Settings;
}
