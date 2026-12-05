// Round 10 drawn faces: Chad's picks from the Face Picker (2026-10-05 16:12 UTC), copied from models/faces/picks-r10.json.
// Each entry replaces that player's skin, hair, height and build, and gives them a drawn face (Rocky keeps his dog head).
// Everyone starts clean shaven; facial hair comes only from face.beard. Naptime stays height 2 (as on main) until Chad confirms.
import type { CustomPlayer } from "./types";

export const FACES: Record<string, Pick<CustomPlayer, "height" | "build"> & { skin: string; hair: string; beardColor: string; face: NonNullable<CustomPlayer["head"]["face"]> }> = {
  "felsy": { height: 3, build: 1, skin: "#fdc394", hair: "#c9a062", beardColor: "#ab8853", face: {"mode":"drawn","style":"fringe","beard":"none","eye":"#4a78b8","brow":1,"faceW":0.82} },
  "fluff": { height: 2, build: 1, skin: "#f5a76d", hair: "#2b1a12", beardColor: "#25160f", face: {"mode":"drawn","style":"part-left","beard":"none","eye":"#5a3a22","brow":1.1,"faceW":0.82} },
  "gob": { height: 2, build: 2, skin: "#f6a465", hair: "#2b2b2b", beardColor: "#252525", face: {"mode":"drawn","style":"front-spikes","beard":"stubble","eye":"#5a3a22","brow":1.3,"faceW":0.84} },
  "hoss": { height: 2, build: 3, skin: "#f7a669", hair: "#7a3a1c", beardColor: "#683118", face: {"mode":"drawn","style":"crew","beard":"none","eye":"#4a78b8","brow":1,"faceW":0.88} },
  "naptime": { height: 2, build: 2, skin: "#f5a064", hair: "#816046", beardColor: "#6e523c", face: {"mode":"drawn","style":"part-left","beard":"stubble","eye":"#4a78b8","brow":1.1,"faceW":0.84} },
  "ricky-rick": { height: 2, build: 1, skin: "#a46437", hair: "#251910", beardColor: "#1f150e", face: {"mode":"drawn","style":"deep-part","beard":"stubble","eye":"#3a2416","brow":1.4,"faceW":0.8} },
  "tank": { height: 2, build: 4, skin: "#fcb272", hair: "#3e2313", beardColor: "#351e10", face: {"mode":"drawn","style":"quiff","beard":"full","eye":"#4a78b8","brow":1.1,"faceW":0.9} },
};
