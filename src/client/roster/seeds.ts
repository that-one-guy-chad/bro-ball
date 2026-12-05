// Placeholder players that fill the select screen to 8 until more friends are added under players/.
// Same shape as players/<id>/player.json (as synced by scripts/sync-roster.mjs), so a real player can replace any of them.
import type { CustomPlayer } from "./types";

// Everyone starts at 3 in every rating (see ARCHETYPES); an optional tuple here (24 points total) sets SPD PAS STL DNK BLK 3PT REB POW.
// The archetype is only a look and a default; the ratings alone drive the game and the CPU.
const seed = (id: string, name: string, archetype: CustomPlayer["archetype"], height: number, build: number,
  skin: string, hair: string, head: CustomPlayer["head"], r?: [number, number, number, number, number, number, number, number]): CustomPlayer =>
  ({ id, name, height, build, archetype, ratings: r ? { spd: r[0], pas: r[1], stl: r[2], dnk: r[3], blk: r[4], thr: r[5], reb: r[6], pow: r[7] } : {}, colors: { skin, hair, beard: hair }, head, bodyTweak: {} });

// Chad's 8 names (2026-10-04). Everyone but Tank is a placeholder until their player is built:
// a stand-in body in game. Select-screen art comes from renders/ via portraits.ts. Archetypes are stand-ins too.
export const SEEDS: CustomPlayer[] = [
  seed("felsy", "Felsy", "power", 2, 1, "#f0c39b", "#6b4423", { style: "short" }, [2, 2, 3, 4, 5, 1, 4, 3]),
  seed("fluff", "Fluff", "general", 2, 4, "#d39467", "#20140e", { style: "afro" }, [5, 5, 3, 3, 1, 3, 2, 2]),
  seed("gob", "Gob", "sharpshooter", 1, 2, "#f0c39b", "#2b2b2b", { style: "short" }, [5, 3, 3, 2, 1, 5, 3, 2]),
  seed("hoss", "Hoss", "power", 3, 3, "#a7683f", "#17100b", { style: "flattop", beard: true }, [2, 2, 2, 5, 4, 1, 5, 3]),
  seed("naptime", "Naptime", "general", 2, 2, "#6c3f26", "#1d130d", { style: "bald" }, [3, 4, 5, 1, 2, 2, 2, 5]),
  seed("ricky-rick", "Ricky Rick", "sharpshooter", 2, 1, "#d39467", "#24180f", { style: "slick" }, [4, 4, 2, 2, 1, 5, 3, 3]),
  // Rocky is 15% shorter than the shortest height: the short limb lengths (0.88) x 0.85
  { ...seed("rocky", "Rocky", "dog", 1, 3, "#f0c39b", "#3b2416", { style: "short", beard: true }),
    bodyTweak: { thigh: 13.84, shin: 13.84, torso: 19.45, upper: 10.47, fore: 9.72 } },
].map((p) => ({ ...p, placeholder: true }));
