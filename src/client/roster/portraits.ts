// Select-screen headshots, copied from dunk_fest_images/renders.
import felsy from "./renders/felsy.jpg";
import fluff from "./renders/fluff.jpg";
import gob from "./renders/gob.jpg";
import hollis from "./renders/hollis.jpg";
import naptime from "./renders/naptime.jpg";
import rickyRick from "./renders/ricky-rick.jpg";
import rocky from "./renders/rocky.jpg";
import tank from "./renders/tank.jpg";

/** hollis.jpg is the render for Hoss. */
export const PORTRAITS: Record<string, string> = {
  felsy,
  fluff,
  gob,
  hoss: hollis,
  naptime,
  "ricky-rick": rickyRick,
  rocky,
  tank,
};
