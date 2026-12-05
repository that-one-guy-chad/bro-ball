import type { ArchetypeId, Ratings } from "../../sim/archetypes";
import type { HeadLook } from "../sprites/dunk-sprites.js";

/** A player's one level 4 special dunk. "special" is the Shatter Special; the others are scripted (sim/specials.ts). */
export type SpecialDunk = "special" | "mario" | "backboard";
export const SPECIAL_DUNKS: SpecialDunk[] = ["special", "mario", "backboard"];
export const SPECIAL_LABELS: Record<SpecialDunk, string> = { special: "Shatter Special", mario: "The Mario", backboard: "The Backboard" };
/** The sim's name for it. */
export const SPECIAL_MOVE: Record<SpecialDunk, "shatter" | "mario" | "backboard"> = { special: "shatter", mario: "mario", backboard: "backboard" };

/** Optional gear. A colour per item; "" or absent = none (shoes always have a colour). */
export interface Gear { shoe?: string; armL?: string; armR?: string; band?: string; hat?: string }

/** A friend from players/<id>/player.json, as much as the game needs. */
export interface CustomPlayer {
  id: string;
  name: string;
  height: number; // 1-3
  build: number; // 1-4
  archetype: ArchetypeId;
  ratings: Partial<Ratings>;
  colors: { skin: string; hair: string; beard: string };
  head: Partial<HeadLook> & { mode?: string };
  bodyTweak: Record<string, number>;
  gear?: Gear;
  specialDunk?: SpecialDunk; // the player's one special dunk (slow motion and spotlight); default Shatter
  placeholder?: boolean; // stand-in body in game until the player is built
  portrait?: string; // select-screen headshot: a bundled image URL, or a data URL from players/<id>/<art.portrait>
}
