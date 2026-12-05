// Leagues: how people sign in. Each league has its own players and its own saved edits.
// Everything the rest of the game needs goes through this file, so moving to a server backend
// later means replacing the bodies of these functions (login, loadEdits, saveEdit) and nothing else.

import { applyLeague, baseIds, type PlayerEdit } from "./roster/index";

export interface League { id: string; name: string; pin: string; playerIds: string[]; defaults?: Record<string, PlayerEdit> }

export const LEAGUES: League[] = [
  { id: "home", name: "Home League", pin: "", playerIds: baseIds(),
    // Shipped starting edits; a player's own saved edit on this device replaces the default for that player.
    defaults: {"tank":{"height":2,"hairStyle":"curly","hair":"#2b1a12","build":4,"ratings":{"spd":5,"dnk":5,"blk":1,"pow":3,"reb":3,"pas":3,"stl":1,"thr":3},"gear":{"shoe":"#f2f2f2","armL":"","armR":"#f2f2f2","band":"#7bafd4"},"beard":"mustache-light","eye":"#6aa0d8","skin":"#e0a070","specialDunk":"mario"},"gob":{"gear":{"shoe":"#f2f2f2","armL":"#4b9cd3","band":""},"height":2,"beard":"full"},"felsy":{"height":3,"hairStyle":"ref-sidepart","beard":"stubble","hair":"#c9a062","skin":"#fdc394","gear":{"shoe":"#a2aaad","hat":"#7bafd4"},"name":"FELSY","build":1},"naptime":{"name":"NAP TIME"},"hoss":{"gear":{"hat":"#f2f2f2"}},"ricky-rick":{"ratings":{"dnk":1},"build":1,"height":2,"beard":"light","skin":"#c98350"}} },
];

const KEY = "dunk-fest-league:";
let current: League | null = null;
let edits: Record<string, PlayerEdit> = {}; // the signed-in league's edits, kept in memory so a blocked localStorage only loses them on reload

export const currentLeague = () => current;

function store(): Storage | null { try { return window.localStorage; } catch { return null; } }

function loadEdits(id: string): Record<string, PlayerEdit> {
  const defaults = LEAGUES.find((l) => l.id === id)?.defaults ?? {};
  try { return { ...defaults, ...(JSON.parse(store()?.getItem(KEY + id) ?? "{}") as Record<string, PlayerEdit>) }; } catch { return { ...defaults }; }
}

/** Checks the PIN and, when it is right, switches the whole game to that league's players. */
export function login(id: string, pin: string): boolean {
  const l = LEAGUES.find((x) => x.id === id);
  if (!l || l.pin !== pin) return false;
  current = l;
  edits = loadEdits(l.id);
  applyLeague(l.playerIds, edits);
  try { store()?.setItem(KEY + "last", l.id); } catch { /* private mode: just don't remember it */ }
  return true;
}

export function logout() { current = null; }

/** The league that was last signed in to on this device, so the login screen starts on it. */
export function lastLeagueIndex(): number {
  const id = store()?.getItem(KEY + "last");
  return Math.max(0, LEAGUES.findIndex((l) => l.id === id));
}

export function currentEdit(playerId: string): PlayerEdit { return edits[playerId] ?? {}; }

/** Saves one player's edit for the signed-in league (null clears it back to the built-in player) and applies it now. */
export function saveEdit(playerId: string, edit: PlayerEdit | null) {
  if (!current) return;
  if (edit) edits[playerId] = edit; else delete edits[playerId];
  try { store()?.setItem(KEY + current.id, JSON.stringify(edits)); } catch { /* storage full or blocked: the edit lasts until reload */ }
  applyLeague(current.playerIds, edits);
}
