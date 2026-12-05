// Everyone on the select screen: the real players from players/ first, then seeds, 8 in all.
import { RATING_LABELS, RATING_MAX, type Ratings } from "../../sim/archetypes";
import type { HeadFace } from "../sprites/dunk-sprites.js";
import { FACES } from "./faces";
import { PORTRAITS } from "./portraits";
import { ROSTER } from "./roster";
import { SEEDS } from "./seeds";
import { SPECIAL_DUNKS, type CustomPlayer, type Gear, type SpecialDunk } from "./types";

// alphabetical, except Rocky always sits last (bottom right), per Chad
const byName = (a: CustomPlayer, b: CustomPlayer) => (a.id === "rocky" ? 1 : b.id === "rocky" ? -1 : a.name.localeCompare(b.name));
const BASE: CustomPlayer[] = [...ROSTER, ...SEEDS.filter((s) => !ROSTER.some((r) => r.id === s.id))].slice(0, 8).sort(byName)
  .map((p) => (PORTRAITS[p.id] ? { ...p, portrait: PORTRAITS[p.id] } : p))
  .map((p) => {
    const f = FACES[p.id];
    if (!f) return p;
    return { ...p, height: f.height, build: f.build, colors: { skin: f.skin, hair: f.hair, beard: f.beardColor },
      head: { style: "short" as const, face: f.face }, placeholder: false };
  })
  .map((p) => (p.build === 2 ? { ...p, build: 3 } : p)); // "a bit bigger" was retired: everyone who had it is now muscular

/** The players in the signed-in league, with that league's edits applied. Changed in place by applyLeague(). */
export const PLAYERS: CustomPlayer[] = [...BASE];
export const playerById = (id: string | null | undefined) => (id ? PLAYERS.find((p) => p.id === id) : undefined);
export const baseIds = () => BASE.map((p) => p.id);
export const basePlayer = (id: string) => BASE.find((p) => p.id === id);

/** What a league lets its members change on a player. Anything left out keeps the built-in value. */
export interface PlayerEdit {
  name?: string;
  height?: number; build?: number;
  hairStyle?: NonNullable<HeadFace["style"]>;
  beard?: NonNullable<HeadFace["beard"]>;
  hair?: string; skin?: string; eye?: string;
  gear?: Gear;
  ratings?: Partial<Ratings>;
  specialDunk?: SpecialDunk;
}
/** Rocky (the dog) is not editable. */
export const isEditable = (p: CustomPlayer) => p.archetype !== "dog";

// Ratings saved before the 1-5 scale were 1-10 and could include old keys; keep only today's, clamped.
function cleanRatings(r: Partial<Ratings> | undefined): Partial<Ratings> {
  const out: Partial<Ratings> = {};
  for (const [k] of RATING_LABELS) if (r && typeof r[k] === "number") out[k] = Math.max(1, Math.min(RATING_MAX, Math.round(r[k]!)));
  return out;
}

function withEdit(p: CustomPlayer, e: PlayerEdit): CustomPlayer {
  const face: HeadFace = { mode: "drawn", beard: "none", eye: "#4a78b8", brow: 1, faceW: 0.84, ...p.head.face };
  if (e.hairStyle) face.style = e.hairStyle;
  if (e.beard) face.beard = e.beard;
  if (e.eye) face.eye = e.eye;
  return {
    ...p,
    name: p.name,
    height: e.height ?? p.height,
    build: e.build === 2 ? 3 : e.build ?? p.build, // edits saved before "a bit bigger" was retired
    colors: { skin: e.skin ?? p.colors.skin, hair: e.hair ?? p.colors.hair, beard: e.hair ?? p.colors.beard },
    head: e.hairStyle || e.beard || e.eye ? { ...p.head, style: p.head.style ?? "short", face } : p.head,
    ratings: { ...p.ratings, ...cleanRatings(e.ratings) },
    gear: e.gear ? { ...p.gear, ...e.gear } : p.gear,
    specialDunk: e.specialDunk && SPECIAL_DUNKS.includes(e.specialDunk) ? e.specialDunk : p.specialDunk,
  };
}

/** Sets who is in the roster (null = everyone) and applies their saved edits. */
export function applyLeague(ids: string[] | null, edits: Record<string, PlayerEdit>) {
  PLAYERS.length = 0;
  for (const b of BASE) {
    if (ids && !ids.includes(b.id)) continue;
    const e = edits[b.id];
    PLAYERS.push(e && isEditable(b) ? withEdit(b, e) : b);
  }
}
export type { CustomPlayer };
