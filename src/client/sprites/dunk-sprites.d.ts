// Types for dunk-sprites.js
export type DunkType = "layup" | "reverse" | "twohand" | "tomahawk" | "cradle" | "kneeup" | "betweenlegs" | "back540" | "glide" | "windmill" | "spin" | "flip" | "special";
export type SpAnim = `sp:${"stomp" | "crouch" | "throw" | "reach"}`;
export type Anim = SpAnim | "idle" | "run" | "turbo" | "shoot" | "block" | "jump" | "pass" | "shove" | "steal" | "hang" | "hangswing" | "soar" | "land" | `dunk:${DunkType}`;
export interface HeadFace {
  /** "drawn" is Chad's pick; "photo" and "hybrid" need a headshot texture in `photo`. */ mode: "drawn" | "photo" | "hybrid";
  /** Hair shape. Round 10 added the short styles from "part-left" on. */
  style?: "swept" | "sidepart" | "spiky" | "curly" | "crop" | "receding" | "part-left" | "part-right" | "deep-part" | "crew" | "buzz" | "quiff" | "fringe" | "messy" | "tight-curls" | "ref-sidepart" | "front-spikes" | "messy-curls" | "curly-top";
  /** Beard coloured by head.beardColor. */ beard?: "none" | "stubble" | "light" | "full" | "mustache" | "mustache-stubble" | "mustache-light";
  /** Iris colour. */ eye?: string; /** Brow thickness (1 = normal). */ brow?: number; /** Face width (0.82 default). */ faceW?: number;
  photo?: PhotoSource | null; tint?: [number, number, number];
}
export interface HeadLook {
  style: "short" | "afro" | "flattop" | "bald" | "slick" | "dog";
  /** Dog head colours (style "dog"); the coat is look.skin. */ dog?: { dark?: string; tan?: string; cream?: string; white?: string; nose?: string } | null;
  hair?: string; band?: string | null; /** Backwards cap colour; shows buzzed hair under it. */ hat?: string | null; beard?: boolean;
  /** Mustache drawn in beardColor (or the hair colour). */ mustache?: boolean;
  /** Glasses frame colour; null or absent for none. */ glasses?: string | null;
  /** Beard and mustache colour; defaults to the hair colour. */ beardColor?: string | null;
  photo?: PhotoSource | null;
  /** Head size; the head is rendered at 24 px x scale (not stretched). Default 1. Chad's pick: 2.5. */ scale?: number;
  /** Big-head face (eye whites, grin, speckled stubble) when scale >= 1.8. */ hd?: boolean;
  /** Iris colour for the hd face. */ eye?: string | null;
  /** Drawn face (round 9): when set, renderHeadFace draws the head at its final pixel size (scale x sprite scale). Overrides hd. */
  face?: HeadFace | null;
}
/** Opt-in outfit layer (Skeleton+). Setting it swaps in drawPlayerPlus. */
export interface Outfit {
  boots?: boolean; sleeves?: boolean; vneck?: boolean; belt?: boolean; pouch?: boolean; hairyLegs?: boolean;
  /** Dog parts: bare paws for hands and feet (overrides boots and shoes), a tail that swishes with the stride, and brindle streaks on the coat. */ paws?: boolean; tail?: boolean; fur?: boolean;
  /** Rim light colour on the left edge, or null. */ rim?: string | null;
  /** Material colours: boot, sole, bootcol, belt, buckle, pouch, hem, vtrim, paw. */ colors?: Record<string, string>;
}
export interface PhotoSource { id: number; w: number; h: number; d: Uint8ClampedArray; hair: string; skin: string }
export type BuildName = "guard" | "wing" | "big";
/** Custom body in art px at scale 1; missing keys come from "wing". */
export interface BodyNumbers {
  k?: number; thigh?: number; shin?: number; torso?: number; upper?: number; fore?: number;
  shW?: number; hipW?: number; tR?: number; tR2?: number;
  /** Arm and leg thickness multipliers (1 = stock). */ armK?: number; legK?: number;
  /** Shoulder muscle radius in px (0 = none). */ delt?: number;
  /** Gut size (0 = none, about 1.4 = chubby). */ belly?: number;
  /** Raise the head (px along the spine) and push it toward the camera (px) so wide shoulders don't cover the face. */ neckUp?: number; headZ?: number;
}
export const BUILDS: Record<BuildName, Required<Pick<BodyNumbers, "k" | "thigh" | "shin" | "torso" | "upper" | "fore" | "shW" | "hipW" | "tR" | "tR2">>>;
/** A preset name or body numbers -> a complete body (object input merges over "wing"). */
export function resolveBuild(b?: BuildName | BodyNumbers): Required<Omit<BodyNumbers, "neckUp" | "headZ">> & Pick<BodyNumbers, "neckUp" | "headZ">;
/** Team kit (Classic): cuts the jersey to a scoop-neck tank top with look.trim binding and a trim stripe down each shorts leg. Ignored when outfit is set. */
export interface Kit {
  /** Up to two digits, front and back. */ number?: string;
  /** Number colour (default trim). */ ink?: string;
}
export interface Look {
  skin: string; jersey: string; shorts?: string; trim?: string; shoe?: string;
  /** Bands around the upper arm (the player's left / right), colour or absent for none. */ armbandL?: string | null; armbandR?: string | null;
  build?: BuildName | BodyNumbers;
  head?: HeadLook;
  outfit?: Outfit | null;
  kit?: Kit | null;
}
export interface Sprite { canvas: HTMLCanvasElement; ax: number; ay: number }
export class PlayerSprites {
  constructor(look: Look, opts?: { scale?: number });
  setLook(look: Look): void;
  setScale(k: number): void;
  /** run/turbo/idle: t = seconds (loops). shoot, block, jump, pass, shove, steal, dunk:*, hang, land: t = phase 0..1. facing = screen angle in radians (0 = E, PI/2 = S/toward camera). */
  frame(anim: Anim, facing: number, t: number, opts?: { ball?: boolean }): Sprite;
  draw(g: CanvasRenderingContext2D, anim: Anim, facing: number, t: number, x: number, y: number, opts?: { ball?: boolean }): Sprite;
  prebake(anims?: Anim[], sliceMs?: number, onProgress?: (done: number) => void, ballless?: boolean): Promise<void>;
  readonly size: number;
}
export const SHOT_KEYS: { gather: number; liftoff: number; set: number; release: number; land: number; done: number };
export const JUMP_SECONDS: number;
export const ACTION_SECONDS: { pass: number; shove: number; steal: number };
export const ACTION_KEYS: { pass: { release: number }; shove: { contact: number }; steal: { contact: number } };
export const SHOT_TIMES: { release: number; land: number; done: number };
export function shotPhaseFromPress(seconds: number): number;
export const DUNK_TYPES: DunkType[];
export const DUNK_NAMES: Record<DunkType, string>;
export const BALL_RADIUS: number;
export const SKIN_PRESETS: string[];
export const HEAD_PRESETS: Array<HeadLook & { name: string }>;
export function facingFromVelocity(vx: number, vz: number): number;
export function snap8(angle: number): number;
export function photoFromImage(img: HTMLImageElement | HTMLCanvasElement): PhotoSource;
export function drawShatter(g: CanvasRenderingContext2D, corners: [number, number][], t: number, opts?: { count?: number; floorY?: number; scale?: number; seed?: number }): void;
/** Shatter Special cinematic curve. u = dunk phase 0..1, since = game seconds since the slam (null before it).
 *  Multiply the sim's dt by timeScale while active; it stays 1 until after liftoff so the press is never slowed. */
export function shatterCine(u: number, since: number | null): { c: number; timeScale: number; zoom: number; dark: number; active: boolean };
/** Zoom the finished frame so (fx, fy) is centred, nearest-neighbour. Returns the source rect origin and scale, or undefined at zoom 1. */
export function cineZoom(g: CanvasRenderingContext2D, zoom: number, fx: number, fy: number): { sx: number; sy: number; s: number } | undefined;
/** Lights down plus two spotlights from the top corners. (cx, cy) = player's body centre, r = lit radius, (fx, fy) = floor point for the light pool; all in screen px after zoom. */
export function cineLights(g: CanvasRenderingContext2D, dark: number, cx: number, cy: number, r: number, fx: number, fy: number): void;
/** Shatter Special: game seconds of the "hangswing" anim after the slam (use it instead of "hang"). */
export const HANG_SWING_SECONDS: number;
/** Shatter Special: game seconds the spin + flip takes in the air. */
export const SPECIAL_AIR_SECONDS: number;
/** Shatter Special from anywhere: since = game seconds since takeoff, flight = total air time your sim picked.
 *  Long flights play "soar" (t in seconds, loops) first, then "dunk:special" over its last SPECIAL_AIR_SECONDS. Pass cineU to shatterCine. */
export function specialFlight(since: number, flight: number): { anim: Anim; t: number; cineU: number };
export function renderHeadFace(spec: object, yaw: number): { w: number; h: number; px: Uint32Array; native?: boolean };

/** Like cineLights for two people: left beam on spots[0], right beam on spots[1]. */
export function cineLightsMulti(g: CanvasRenderingContext2D, dark: number, spots: Array<{ cx: number; cy: number; r: number; fx: number; fy: number }>): void;
